/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
import { Reflector } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GeoCatalogController } from './controllers/geo-catalog.controller';
import { GeoCatalogQueryDto } from './dto/geo-catalog-query.dto';
import { GlobalGeoAdminGuard } from './guards/global-geo-admin.guard';
import { GeoCatalogRepository } from './repositories/geo-catalog.repository';
import { GeoCatalogService } from './services/geo-catalog.service';
import { GeoCatalogWriteService } from './services/geo-catalog-write.service';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';

jest.mock('../../../generated/prisma/client', () => ({
  UserRole: { SUPER_ADMIN: 'SUPER_ADMIN' },
  Prisma: {
    TransactionIsolationLevel: { Serializable: 'Serializable' },
    PrismaClientKnownRequestError: class extends Error {},
  },
}));
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));

describe('global geographic catalog access', () => {
  it('requires a global SUPER_ADMIN on every controller method', () => {
    expect(new Reflector().get(ROLES_KEY, GeoCatalogController)).toEqual([
      'SUPER_ADMIN',
    ]);
    const guard = new GlobalGeoAdminGuard();
    const context = (role: string, tenantId: string | null) => ({
      switchToHttp: () => ({
        getRequest: () => ({ user: { role, tenantId } }),
      }),
    });
    expect(guard.canActivate(context('SUPER_ADMIN', null) as never)).toBe(true);
    for (const [role, tenantId] of [
      ['TENANT_ADMIN', 'tenant-1'],
      ['SUPER_ADMIN', 'tenant-1'],
      ['AGENT', null],
    ]) {
      expect(() =>
        guard.canActivate(context(role as string, tenantId) as never),
      ).toThrow();
    }
  });

  it('rejects invalid levels and unbounded list requests', async () => {
    const service = new GeoCatalogService({
      list: jest.fn(),
      options: jest.fn(),
    } as never);
    expect(() => service.level('properties')).toThrow();
    const invalid = plainToInstance(GeoCatalogQueryDto, {
      page: '-1',
      limit: '1000',
      sort: 'postalCode',
    });
    expect(await validate(invalid)).toHaveLength(3);
  });
});

describe('catalog basic writes', () => {
  const tx = {
    department: { findFirst: jest.fn() },
    locality: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    neighborhood: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    subNeighborhood: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    geoExternalRecord: { create: jest.fn() },
    geoCorrespondence: { create: jest.fn() },
    geoCatalogOperation: { create: jest.fn() },
  };
  const database = {
    $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };
  const geo = { hasLifecycle: jest.fn().mockResolvedValue(true) };
  const cache = { invalidateCache: jest.fn() };
  const service = new GeoCatalogWriteService(
    database as never,
    geo as never,
    cache as never,
  );
  beforeEach(() => {
    jest.clearAllMocks();
    geo.hasLifecycle.mockResolvedValue(true);
    tx.department.findFirst.mockResolvedValue({
      id: 'commune-14',
      provinceId: 'caba',
      province: { countryId: 'argentina' },
    });
    tx.locality.findFirst.mockResolvedValue(null);
    tx.locality.create.mockResolvedValue({ id: 'new-id', name: 'Zona Nueva' });
    tx.geoExternalRecord.create.mockResolvedValue({ id: 'source-id' });
  });

  it('refuses writes before the migration', async () => {
    geo.hasLifecycle.mockResolvedValue(false);
    await expect(
      service.create(
        'localities',
        { name: 'Nueva', provinceId: 'caba', departmentId: 'commune-14' },
        'su-id',
      ),
    ).rejects.toThrow('pendiente de migración');
    expect(database.$transaction).not.toHaveBeenCalled();
  });

  it('creates a V2 locality with internal pending provenance and actor atomically', async () => {
    await service.create(
      'localities',
      {
        name: 'Zona Nueva',
        provinceId: 'caba',
        departmentId: 'commune-14',
        postalCode: '',
      },
      'su-id',
    );
    expect(tx.locality.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        provinceId: 'caba',
        departmentId: 'commune-14',
        catalogStatus: 'V2_SELECTABLE',
        legacyVisible: false,
        postalCode: null,
        slug: 'zona-nueva',
      }),
    });
    expect(tx.geoExternalRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        source: 'VALORAR_MANUAL',
        externalId: 'new-id',
      }),
    });
    expect(tx.geoCorrespondence.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: 'PENDING',
        localityId: 'new-id',
      }),
    });
    expect(tx.geoCatalogOperation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ actorUserId: 'su-id', action: 'CREATE' }),
    });
    expect(cache.invalidateCache).toHaveBeenCalled();
  });

  it('rejects equivalent names and incompatible parents', async () => {
    tx.locality.findFirst.mockResolvedValue({ id: 'old-id' });
    await expect(
      service.create(
        'localities',
        { name: 'Zona Nueva', provinceId: 'caba', departmentId: 'commune-14' },
        'su-id',
      ),
    ).rejects.toThrow('equivalente');
    tx.department.findFirst.mockResolvedValue(null);
    await expect(
      service.create(
        'localities',
        { name: 'Otra', provinceId: 'caba', departmentId: 'foreign' },
        'su-id',
      ),
    ).rejects.toThrow('incompatible');
    expect(tx.locality.create).not.toHaveBeenCalled();
  });

  it('keeps V1 immutable, preserves slug and blocks activation under inactive parents', async () => {
    tx.locality.findUnique.mockResolvedValue({
      id: 'old-id',
      name: 'Viejo',
      slug: 'viejo',
      departmentId: 'commune-14',
      catalogStatus: 'LEGACY_PENDING',
    });
    await expect(
      service.update('localities', 'old-id', { name: 'Nuevo' }, 'su-id'),
    ).rejects.toThrow('solo de consulta');
    tx.locality.findUnique.mockResolvedValue({
      id: 'old-id',
      name: 'Viejo',
      slug: 'viejo',
      departmentId: 'commune-14',
      catalogStatus: 'V2_SELECTABLE',
    });
    tx.locality.update.mockResolvedValue({ id: 'old-id' });
    tx.locality.findFirst.mockResolvedValue(null);
    await service.update('localities', 'old-id', { name: 'Nuevo' }, 'su-id');
    expect(tx.locality.update.mock.calls[0][0].data).toEqual({
      name: 'Nuevo',
      search: 'nuevo',
    });
    tx.department.findFirst.mockResolvedValue(null);
    await expect(
      service.update('localities', 'old-id', { isActive: true }, 'su-id'),
    ).rejects.toThrow('padre inactivo');
  });
});

describe('catalog read models', () => {
  const db = {
    country: { count: jest.fn(), findMany: jest.fn() },
    province: { count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    department: { count: jest.fn(), findMany: jest.fn() },
    locality: { count: jest.fn(), findMany: jest.fn() },
    neighborhood: { count: jest.fn(), findMany: jest.fn() },
    subNeighborhood: { count: jest.fn(), findMany: jest.fn() },
    property: { count: jest.fn() },
    development: { count: jest.fn() },
    rentalContract: { count: jest.fn() },
    geoCorrespondence: { findMany: jest.fn() },
  };
  const repo = new GeoCatalogRepository(
    db as never,
    { hasLifecycle: jest.fn().mockResolvedValue(false) } as never,
  );
  beforeEach(() => {
    jest.clearAllMocks();
    for (const model of [
      db.country,
      db.province,
      db.department,
      db.locality,
      db.neighborhood,
      db.subNeighborhood,
    ]) {
      model.count.mockResolvedValue(13000);
      model.findMany.mockResolvedValue([]);
    }
    db.geoCorrespondence.findMany.mockResolvedValue([]);
    db.province.findUnique.mockResolvedValue({ isoCode: 'AR-B' });
    db.property.count.mockResolvedValue(3);
    db.development.count.mockResolvedValue(2);
    db.rentalContract.count.mockResolvedValue(1);
  });

  it('paginates V2 locally and filters normalized names and departments on the server', async () => {
    const page = await repo.list('localities', {
      page: 2,
      limit: 20,
      parentId: 'commune-14',
      provinceId: 'caba',
      q: 'Pálermo',
      sort: 'name',
      direction: 'desc',
    });
    expect(page.items).toEqual([]);
    expect(page.total).toBe(13000);
    expect(db.locality.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 20,
        where: {
          departmentId: 'commune-14',
          provinceId: 'caba',
          catalogStatus: 'V2_SELECTABLE',
          search: { contains: 'palermo', mode: 'insensitive' },
        },
      }),
    );
    expect(db.locality.findMany.mock.calls[0][0].select).not.toHaveProperty(
      'legacyVisible',
    );
  });

  it('keeps historical V1 separate, scoped by province and without changing visibility', async () => {
    await repo.list('localities', {
      catalog: 'V1',
      parentId: 'caba',
      limit: 20,
    });
    expect(db.locality.findMany.mock.calls[0][0].where).toEqual({
      provinceId: 'caba',
      catalogStatus: 'LEGACY_PENDING',
    });
  });

  it('scopes descendant results by a selected country before a province is chosen', async () => {
    await repo.list('departments', { countryId: 'ar' });
    expect(db.department.findMany.mock.calls[0][0].where).toEqual({
      province: { countryId: 'ar' },
    });
    await repo.list('localities', { countryId: 'ar' });
    expect(db.locality.findMany.mock.calls[0][0].where).toEqual({
      province: { countryId: 'ar' },
      catalogStatus: 'V2_SELECTABLE',
    });
    await repo.list('neighborhoods', { countryId: 'ar' });
    expect(db.neighborhood.findMany.mock.calls[0][0].where).toEqual({
      locality: {
        province: { countryId: 'ar' },
        catalogStatus: 'V2_SELECTABLE',
      },
    });
    await repo.list('subneighborhoods', { countryId: 'ar' });
    expect(db.subNeighborhood.findMany.mock.calls[0][0].where).toEqual({
      neighborhood: { locality: { province: { countryId: 'ar' } } },
    });
  });

  it('searches CABA communes by official barrio and paginates by numeric commune order', async () => {
    db.province.findUnique.mockResolvedValue({ isoCode: 'AR-C' });
    db.department.findMany.mockResolvedValue([
      {
        id: '10',
        name: 'Comuna 10',
        localities: [{ name: 'VELEZ SARSFIELD' }],
      },
      { id: '2', name: 'Comuna 2', localities: [{ name: 'RECOLETA' }] },
      { id: '1', name: 'Comuna 1', localities: [{ name: 'SAN NICOLAS' }] },
    ]);
    const page = await repo.list('departments', {
      provinceId: 'caba',
      parentId: 'caba',
      q: 'Recoleta',
      limit: 1,
      page: 2,
    });
    expect(page.total).toBe(3);
    expect(page.items.map((item) => item.name)).toEqual(['Comuna 2']);
    expect(page.items[0]).toMatchObject({ localities: [{ name: 'RECOLETA' }] });
    expect(db.department.count).not.toHaveBeenCalled();
    expect(db.department.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          provinceId: 'caba',
          OR: [
            { search: { contains: 'recoleta', mode: 'insensitive' } },
            {
              localities: {
                some: {
                  catalogStatus: 'V2_SELECTABLE',
                  search: { contains: 'recoleta', mode: 'insensitive' },
                },
              },
            },
          ],
        },
        select: expect.objectContaining({
          localities: {
            where: { catalogStatus: 'V2_SELECTABLE' },
            select: { name: true },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
          },
        }),
      }),
    );
    await repo.list('departments', { provinceId: 'caba', q: '1' });
    expect(db.department.findMany.mock.lastCall?.[0].where.OR[0]).toEqual({
      name: { equals: 'Comuna 1', mode: 'insensitive' },
    });
  });

  it('orders CABA commune filter options numerically and matches a linked barrio', async () => {
    db.province.findUnique.mockResolvedValue({ isoCode: 'AR-C' });
    db.department.findMany.mockResolvedValue([
      {
        id: '10',
        name: 'Comuna 10',
        localities: [{ name: 'VELEZ SARSFIELD' }],
      },
      { id: '2', name: 'Comuna 2', localities: [{ name: 'RECOLETA' }] },
      { id: '1', name: 'Comuna 1', localities: [{ name: 'SAN NICOLAS' }] },
    ]);
    expect(await repo.options('departments', 'caba', 'Vélez')).toEqual([
      { id: '1', name: 'Comuna 1', localities: [{ name: 'SAN NICOLAS' }] },
      { id: '2', name: 'Comuna 2', localities: [{ name: 'RECOLETA' }] },
      {
        id: '10',
        name: 'Comuna 10',
        localities: [{ name: 'VELEZ SARSFIELD' }],
      },
    ]);
    expect(db.department.findMany.mock.lastCall?.[0].where).toEqual({
      provinceId: 'caba',
      isActive: true,
      OR: [
        { search: { contains: 'velez', mode: 'insensitive' } },
        {
          localities: {
            some: {
              catalogStatus: 'V2_SELECTABLE',
              search: { contains: 'velez', mode: 'insensitive' },
            },
          },
        },
      ],
    });
    db.province.findUnique.mockResolvedValue({ isoCode: 'AR-B' });
    await repo.options('departments', 'ba', 'Vélez');
    expect(db.department.findMany.mock.lastCall?.[0]).toEqual(
      expect.objectContaining({
        where: {
          provinceId: 'ba',
          isActive: true,
          search: { contains: 'velez', mode: 'insensitive' },
        },
        take: 50,
        select: { id: true, name: true },
      }),
    );
  });

  it('shows CABA zones under their real locality and reports provenance as pending rather than verified', async () => {
    db.neighborhood.findMany.mockResolvedValue([
      {
        id: 'soho',
        name: 'Palermo Soho',
        slug: 'palermo-soho',
        createdAt: new Date(),
        locality: { name: 'PALERMO', province: { name: 'Capital Federal' } },
      },
    ]);
    db.geoCorrespondence.findMany.mockResolvedValue([
      {
        neighborhoodId: 'soho',
        externalRecord: { source: 'MANUAL_GCBA' },
        status: 'PENDING',
        relation: 'IDENTITY',
      },
    ]);
    const page = await repo.list('neighborhoods', {
      parentId: 'palermo',
      limit: 20,
    });
    expect(db.neighborhood.findMany.mock.calls[0][0].where).toEqual({
      localityId: 'palermo',
    });
    expect(page.items[0]).toMatchObject({
      locality: { name: 'PALERMO' },
      provenance: [{ source: 'MANUAL_GCBA', status: 'PENDING' }],
    });
  });

  it('presents official CABA barrios as Locality and commercial zones as Neighborhood', async () => {
    db.province.findUnique.mockResolvedValue({ isoCode: 'AR-C' });
    await repo.list('neighborhoods', {
      provinceId: 'caba',
      parentId: 'commune-14',
    });
    expect(db.locality.findMany.mock.calls[0][0].where).toEqual({
      provinceId: 'caba',
      departmentId: 'commune-14',
      catalogStatus: 'V2_SELECTABLE',
    });
    expect(db.neighborhood.findMany).not.toHaveBeenCalled();
    await repo.list('subneighborhoods', {
      provinceId: 'caba',
      parentId: 'palermo',
    });
    expect(db.neighborhood.findMany.mock.calls[0][0].where).toEqual({
      locality: { provinceId: 'caba', catalogStatus: 'V2_SELECTABLE' },
      localityId: 'palermo',
    });
    expect(db.subNeighborhood.findMany).not.toHaveBeenCalled();
  });

  it('limits dependent options and never fetches the full locality catalog', async () => {
    await repo.options('localities', 'commune-14', 'Pál');
    expect(db.locality.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 50,
        where: {
          departmentId: 'commune-14',
          catalogStatus: 'V2_SELECTABLE',
          department: { isActive: true },
          search: { contains: 'pal', mode: 'insensitive' },
        },
      }),
    );
  });

  it('counts historical business references and direct children without writes', async () => {
    const impact = await repo.impact('departments', 'commune-14');
    expect(impact).toEqual({
      dependents: 13000,
      properties: 3,
      developments: 2,
      contracts: 1,
    });
    expect(db.locality.count).toHaveBeenCalledWith({
      where: { departmentId: 'commune-14' },
    });
    expect(db.rentalContract.count).toHaveBeenCalledWith({
      where: { propertyLocality: { departmentId: 'commune-14' } },
    });
    await repo.impact('subneighborhoods', 'soho-zone');
    expect(db.rentalContract.count).toHaveBeenCalledTimes(1);
  });
});
