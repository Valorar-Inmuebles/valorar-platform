jest.mock('../../../../generated/prisma/client', () => ({
  Prisma: {},
}));

jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

import { DEVELOPMENT_LIST_ORDER_BY } from '../../development/constants/list-order';
import { PublicDevelopmentRepository } from './public-development.repository';

describe('PublicDevelopmentRepository list order', () => {
  it('uses editorial order instead of updatedAt', async () => {
    const findMany = jest
      .fn<Promise<unknown>, [{ orderBy: unknown }]>()
      .mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const prisma = { development: { findMany, count } };
    const repository = new PublicDevelopmentRepository(prisma as never);

    await repository.findManyPublic('tenant-1', {}, { page: 1, limit: 12 });

    expect(findMany.mock.calls[0][0].orderBy).toEqual(
      DEVELOPMENT_LIST_ORDER_BY,
    );
    expect(JSON.stringify(findMany.mock.calls[0][0].orderBy)).not.toContain(
      'updatedAt',
    );
  });

  it('requires an explicit decision in both list and detail without changing legacy eligibility', async () => {
    const findMany = jest
      .fn<Promise<unknown>, [{ where: unknown }]>()
      .mockResolvedValue([]);
    const count = jest
      .fn<Promise<unknown>, [{ where: unknown }]>()
      .mockResolvedValue(0);
    const findFirst = jest
      .fn<Promise<unknown>, [{ where: unknown }]>()
      .mockResolvedValue(null);
    const repository = new PublicDevelopmentRepository({
      development: { findMany, count, findFirst },
    } as never);
    await repository.findManyPublic('tenant-1', {}, { page: 1, limit: 12 });
    await repository.findBySlugPublic('tenant-1', 'historic');
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      tenantId: 'tenant-1',
      isActive: true,
      publicationEnabled: true,
      images: { some: { isCover: true, tenantId: 'tenant-1' } },
    });
    expect(count.mock.calls[0][0].where).toEqual(
      findMany.mock.calls[0][0].where,
    );
    expect(findFirst.mock.calls[0][0].where).toMatchObject({
      tenantId: 'tenant-1',
      slug: 'historic',
      publicationEnabled: true,
    });
  });
});
