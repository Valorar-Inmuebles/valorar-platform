jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));
import type { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { PropertyDeletionEngineRepository } from './property-deletion-engine.repository';

describe('contract history evidence boundary', () => {
  const observed = new Date('2026-10-15T00:00:00Z');
  const repository = new PropertyDeletionEngineRepository({} as PrismaService);
  const findProperty = jest.fn();
  const findHistory = jest.fn();
  const findEvidence = jest.fn();
  const findSource = jest.fn();
  const tx = {
    property: { findFirst: findProperty },
    propertyRentalContractAssociation: { findFirst: findHistory },
    propertyContractHistoryEvidence: { findUnique: findEvidence },
    migrationSourceRef: { findFirst: findSource },
  } as unknown as Prisma.TransactionClient;
  beforeEach(() => {
    jest.resetAllMocks();
    findProperty.mockResolvedValue({ contractHistoryTrackedSince: observed });
    findHistory.mockResolvedValue(null);
    findEvidence.mockResolvedValue(null);
    findSource.mockResolvedValue(null);
  });
  const check = () =>
    repository.assertContractHistoryClear(tx, 'tenant', 'property');
  it('does not mistake observation since INSERT for complete historical coverage', async () => {
    await expect(check()).rejects.toMatchObject({ code: 'HISTORY_UNVERIFIED' });
    expect(findProperty).toHaveBeenCalledWith({
      where: { id: 'property', tenantId: 'tenant' },
      select: { contractHistoryTrackedSince: true },
    });
    expect(findEvidence).toHaveBeenCalledWith({
      where: {
        tenantId_propertyId: { tenantId: 'tenant', propertyId: 'property' },
      },
    });
  });
  it.each(['IMPORTED', 'HISTORICAL_RECREATION', 'UNKNOWN'])(
    'denies %s even with a supplied digest',
    async (origin) => {
      findEvidence.mockResolvedValue({
        origin,
        coverageFrom: observed,
        evidenceRef: 'fixture',
        evidenceDigest: 'a'.repeat(64),
      });
      await expect(check()).rejects.toMatchObject({
        code: 'HISTORY_UNVERIFIED',
      });
    },
  );
  it('requires complete evidence and rejects a source conflict even with a new-identity record', async () => {
    findEvidence.mockResolvedValue({
      origin: 'VERIFIED_NEW_IDENTITY',
      coverageFrom: observed,
      evidenceRef: 'fixture',
      evidenceDigest: 'a'.repeat(64),
    });
    await expect(check()).resolves.toBeUndefined();
    findSource.mockResolvedValue({ id: 'source' });
    await expect(check()).rejects.toMatchObject({ code: 'HISTORY_UNVERIFIED' });
    findSource.mockResolvedValue(null);
    findEvidence.mockResolvedValue({
      origin: 'VERIFIED_NEW_IDENTITY',
      coverageFrom: new Date(0),
      evidenceRef: 'fixture',
      evidenceDigest: 'a'.repeat(64),
    });
    await expect(check()).rejects.toMatchObject({ code: 'HISTORY_UNVERIFIED' });
  });
  it('gives known links precedence over missing coverage', async () => {
    findProperty.mockResolvedValue({ contractHistoryTrackedSince: null });
    findHistory.mockResolvedValue({ id: 'historic' });
    await expect(check()).rejects.toMatchObject({
      code: 'HISTORICAL_CONTRACTS',
    });
    expect(findEvidence).not.toHaveBeenCalled();
  });
});
