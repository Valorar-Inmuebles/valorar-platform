jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));
jest.mock('../../../../generated/prisma/client', () => ({
  Prisma: { PrismaClientKnownRequestError: class extends Error {} },
}));
import {
  PropertyRepository,
  type CreatePropertyData,
} from './property.repository';

const data: CreatePropertyData = {
  tenantId: 'tenant-a',
  createdById: 'user-a',
  title: 'Casa nueva',
  slug: 'casa-nueva',
  propertyType: 'HOUSE',
  city: 'Rosario',
};

describe('new Property evidence issuance', () => {
  const observed = new Date('2026-10-21T12:00:00Z');
  const property = {
    ...data,
    id: 'new-property',
    contractHistoryTrackedSince: observed,
  };
  const create = jest.fn();
  const issue = jest.fn((input: unknown) => Promise.resolve(input));
  const coverage = jest.fn();
  const transaction = jest.fn(async (work: (tx: unknown) => Promise<unknown>) =>
    work({
      property: { create },
      propertyContractHistoryEvidence: { create: issue },
      propertyStorageCoverage: { findUnique: coverage },
    }),
  );
  const repository = new PropertyRepository({
    $transaction: transaction,
  } as never);

  beforeEach(() => {
    jest.clearAllMocks();
    create.mockResolvedValue(property);
    issue.mockResolvedValue({});
    coverage.mockResolvedValue({ tenantId: data.tenantId });
  });

  it('issues scoped evidence from the INSERT observation inside the root transaction', async () => {
    await expect(repository.create(data, true)).resolves.toEqual(property);
    expect(transaction).toHaveBeenCalledTimes(1);
    const issued = issue.mock.calls[0]?.[0] as {
      data: {
        tenantId: string;
        propertyId: string;
        origin: string;
        coverageFrom: Date;
        evidenceRef: string;
        evidenceDigest: string;
      };
    };
    expect(issued.data).toMatchObject({
      tenantId: 'tenant-a',
      propertyId: 'new-property',
      origin: 'VERIFIED_NEW_IDENTITY',
      coverageFrom: observed,
      evidenceRef: 'property-create:v1:new-property',
    });
    expect(issued.data.evidenceDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(coverage).toHaveBeenCalledWith({
      where: { propertyId: 'new-property' },
    });
  });

  it('fails closed when coverage or the evidence issuer is unavailable', async () => {
    coverage.mockResolvedValue(null);
    await expect(repository.create(data, true)).rejects.toThrow(
      'storage observation',
    );
    issue.mockRejectedValue(new Error('evidence unavailable'));
    await expect(repository.create(data, true)).rejects.toThrow(
      'evidence unavailable',
    );
  });

  it('never issues evidence for an unobserved creation', async () => {
    create.mockResolvedValue({
      ...property,
      contractHistoryTrackedSince: null,
    });
    await expect(repository.create(data, true)).rejects.toThrow(
      'history observation',
    );
    expect(issue).not.toHaveBeenCalled();
  });
});
