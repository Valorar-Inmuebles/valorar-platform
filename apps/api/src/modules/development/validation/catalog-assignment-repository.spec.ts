import { NotFoundException } from '@nestjs/common';
import { DevelopmentFeatureAssignmentRepository } from '../../development-feature-assignment/repositories/development-feature-assignment.repository';
import { DevelopmentTypologyFeatureAssignmentRepository } from '../../development-typology-feature-assignment/repositories/development-typology-feature-assignment.repository';
import type { PrismaService } from '../../../prisma/prisma.service';

jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));

jest.mock('../constants/development-feature-categories', () => ({
  isDevelopmentFeatureCategory: (category: string) =>
    ['GENERAL', 'SERVICE', 'AMENITY'].includes(category),
}));

describe.each([
  {
    name: 'project',
    Repository: DevelopmentFeatureAssignmentRepository,
    table: 'developmentFeatureAssignment',
  },
  {
    name: 'typology',
    Repository: DevelopmentTypologyFeatureAssignmentRepository,
    table: 'developmentTypologyFeatureAssignment',
  },
])('$name feature assignments', ({ Repository, table }) => {
  it('rejects a tenant-negative root before any assignment write', async () => {
    const assignment = { deleteMany: jest.fn() };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      [table]: assignment,
    };
    const db = {
      $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
    } as unknown as PrismaService;
    const repository = new Repository(db);
    await expect(
      repository.replaceAll('other-tenant-id', 'tenant-1', []),
    ).rejects.toThrow(NotFoundException);
    expect(assignment.deleteMany).not.toHaveBeenCalled();
  });
  it('preserves an historical assignment ID and its value on unchanged replace', async () => {
    const old = { id: 'existing-id', featureId: 'old-feature', value: '0' };
    const assignment = {
      findMany: jest
        .fn()
        .mockResolvedValueOnce([old])
        .mockResolvedValueOnce([old]),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'root-id' }]),
      propertyFeature: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: old.featureId,
            ruleState: 'LEGACY',
            isActive: false,
            group: null,
            optionSet: null,
            applicability: [],
          },
        ]),
      },
      [table]: assignment,
    };
    const db = {
      $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
    } as unknown as PrismaService;
    const repository = new Repository(db);
    const result = await repository.replaceAll('root-id', 'tenant-1', [
      { featureId: old.featureId, value: old.value },
    ]);
    expect(result).toEqual([old]);
    expect(assignment.createMany).not.toHaveBeenCalled();
    expect(assignment.update).not.toHaveBeenCalled();
    expect(assignment.deleteMany).toHaveBeenCalledWith({
      where: {
        [table === 'developmentFeatureAssignment'
          ? 'developmentId'
          : 'typologyId']: 'root-id',
        tenantId: 'tenant-1',
        featureId: { notIn: ['old-feature'] },
      },
    });
  });
});
