/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { GeoRepository } from './repositories/geo.repository';
import { GeoService } from './services/geo.service';
import type { PrismaService } from '../../prisma/prisma.service';

jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));

describe('geo catalog V1/V2 read isolation', () => {
  it('suppresses inactive localities and descendants of inactive parents after migration, but retains direct ID lookup for history', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const findUnique = jest
      .fn()
      .mockResolvedValue({ id: 'historical', isActive: false });
    const repo = new GeoRepository({
      $queryRaw: jest.fn().mockResolvedValue([{ ready: true }]),
      locality: { findMany, findUnique },
      neighborhood: { findMany },
    } as unknown as PrismaService);
    await repo.findV2Localities('department');
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          department: { isActive: true },
        }),
      }),
    );
    await repo.findV2Neighborhoods('locality');
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          locality: expect.objectContaining({
            isActive: true,
            department: { isActive: true },
          }),
        }),
      }),
    );
    await repo.findLocalitiesByProvinceId('province');
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isActive: true, legacyVisible: true }),
      }),
    );
    expect(await repo.findLocalityById('historical')).toMatchObject({
      id: 'historical',
      isActive: false,
    });
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'historical' } }),
    );
  });
  it('keeps legacy results on V1 while V2 reads accredited selectable localities', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repo = new GeoRepository({
      $queryRaw: jest.fn().mockResolvedValue([{ ready: false }]),
      locality: { findMany },
    } as unknown as PrismaService);
    await repo.findLocalitiesByProvinceId('province', undefined, 50);
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          provinceId: 'province',
          legacyVisible: true,
          OR: [{ departmentId: null }, { department: { isActive: true } }],
        },
        take: 50,
      }),
    );
    await repo.findV2Localities('department', 'Palermo', 20);
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          departmentId: 'department',
          catalogStatus: 'V2_SELECTABLE',
          department: { isActive: true },
          search: { contains: 'palermo', mode: 'insensitive' },
        },
        take: 20,
      }),
    );
  });

  it('never offers neighborhoods from a legacy locality in the V2 selector', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const findFirst = jest.fn().mockResolvedValue(null);
    const repo = new GeoRepository({
      $queryRaw: jest.fn().mockResolvedValue([{ ready: false }]),
      locality: { findFirst },
      neighborhood: { findMany },
    } as unknown as PrismaService);
    await repo.findV2LocalityById('legacy');
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'legacy',
          catalogStatus: 'V2_SELECTABLE',
          departmentId: { not: null },
          department: { isActive: true },
        },
      }),
    );
    await repo.findV2Neighborhoods('v2-locality', 'Barrio', 20);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          localityId: 'v2-locality',
          locality: {
            catalogStatus: 'V2_SELECTABLE',
            department: { isActive: true },
          },
          search: { contains: 'barrio', mode: 'insensitive' },
        },
        take: 20,
      }),
    );
  });
  it('lists only selectable CABA localities in active communes, including their real department ID', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repo = new GeoRepository({
      $queryRaw: jest.fn().mockResolvedValue([{ ready: false }]),
      locality: { findMany },
    } as unknown as PrismaService);
    await repo.findV2CabaNeighborhoods('capital-federal');
    expect(findMany).toHaveBeenCalledWith({
      where: {
        provinceId: 'capital-federal',
        catalogStatus: 'V2_SELECTABLE',
        department: {
          provinceId: 'capital-federal',
          kind: 'COMMUNE',
          isActive: true,
        },
      },
      select: {
        id: true,
        provinceId: true,
        departmentId: true,
        name: true,
        slug: true,
        postalCode: true,
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  });
  it('rejects another province instead of exposing its localities through the CABA endpoint', async () => {
    const findProvinceById = jest.fn().mockResolvedValue({ isoCode: 'AR-B' });
    const findV2CabaNeighborhoods = jest.fn();
    const service = new GeoService({
      findProvinceById,
      findV2CabaNeighborhoods,
    } as unknown as GeoRepository);
    await expect(
      service.findV2CabaNeighborhoods('buenos-aires'),
    ).rejects.toThrow('CABA province not found');
    expect(findV2CabaNeighborhoods).not.toHaveBeenCalled();
    findProvinceById.mockResolvedValue({ isoCode: 'AR-C' });
    await service.findV2CabaNeighborhoods('capital-federal');
    expect(findV2CabaNeighborhoods).toHaveBeenCalledWith('capital-federal');
  });
});
