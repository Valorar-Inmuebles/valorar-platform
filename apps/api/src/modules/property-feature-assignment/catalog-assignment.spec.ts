import { BadRequestException } from '@nestjs/common';
jest.mock('../../../generated/prisma/client', () => ({ Prisma: {} }));
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
import { PropertyFeatureAssignmentRepository } from './repositories/property-feature-assignment.repository';

describe('G2 property assignment transaction (no database)', () => {
  const previous = [{ id: 'old-row', featureId: 'old', value: '0' }];
  const feature = (id: string, overrides: Record<string, unknown> = {}) => ({
    id,
    isActive: true,
    ruleState: 'LEGACY',
    optionSetId: null,
    group: { isActive: true },
    optionSet: null,
    applicability: [],
    ...overrides,
  });
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'property-1' }]),
    property: {
      findFirst: jest.fn().mockResolvedValue({ propertyType: 'HOUSE' }),
    },
    propertyFeatureAssignment: {
      findMany: jest.fn().mockResolvedValue(previous),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn(),
    },
    propertyFeature: { findMany: jest.fn() },
  };
  const repo = new PropertyFeatureAssignmentRepository({
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
  } as never);
  beforeEach(() => jest.clearAllMocks());

  it('retains an inactive historical row and its value while adding a new LEGACY feature', async () => {
    tx.propertyFeature.findMany.mockResolvedValue([
      feature('old', { isActive: false }),
      feature('new'),
    ]);
    await repo.replaceAll('property-1', 'tenant-1', [
      { featureId: 'old', value: '0' },
      { featureId: 'new' },
    ]);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.propertyFeatureAssignment.deleteMany).toHaveBeenCalledWith({
      where: {
        propertyId: 'property-1',
        tenantId: 'tenant-1',
        featureId: { notIn: ['old', 'new'] },
      },
    });
    expect(tx.propertyFeatureAssignment.createMany).toHaveBeenCalledWith({
      data: [
        {
          propertyId: 'property-1',
          tenantId: 'tenant-1',
          featureId: 'new',
          value: null,
        },
      ],
    });
    expect(tx.propertyFeatureAssignment.update).not.toHaveBeenCalled();
  });

  it('rejects a new inactive feature and a competing SINGLE option before any write', async () => {
    tx.propertyFeature.findMany.mockResolvedValue([
      feature('new', { isActive: false }),
    ]);
    await expect(
      repo.replaceAll('property-1', 'tenant-1', [{ featureId: 'new' }]),
    ).rejects.toBeInstanceOf(BadRequestException);
    tx.propertyFeature.findMany.mockResolvedValue([
      feature('old', {
        optionSetId: 'single',
        optionSet: { id: 'single', isActive: true, selectionMode: 'SINGLE' },
      }),
      feature('new', {
        optionSetId: 'single',
        optionSet: { id: 'single', isActive: true, selectionMode: 'SINGLE' },
      }),
    ]);
    await expect(
      repo.replaceAll('property-1', 'tenant-1', [
        { featureId: 'old' },
        { featureId: 'new' },
      ]),
    ).rejects.toThrow('una sola');
    expect(tx.propertyFeatureAssignment.deleteMany).not.toHaveBeenCalled();
  });

  it('checks context/type for ENFORCED only, without activating LEGACY rules', async () => {
    tx.propertyFeature.findMany.mockResolvedValue([
      feature('new', { ruleState: 'ENFORCED' }),
    ]);
    await expect(
      repo.replaceAll('property-1', 'tenant-1', [{ featureId: 'new' }]),
    ).rejects.toThrow('no es aplicable');
    expect(tx.propertyFeatureAssignment.deleteMany).not.toHaveBeenCalled();
  });
});
