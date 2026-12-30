import {
  BadRequestException,
  PreconditionFailedException,
  ValidationPipe,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { CatalogService } from './services/catalog.service';
import { CatalogRepository } from './repositories/catalog.repository';
import {
  CatalogAdminController,
  CatalogReadController,
} from './controllers/catalog.controller';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { GlobalGeoAdminGuard } from '../geo/guards/global-geo-admin.guard';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { CatalogQueryDto, CatalogWriteDto } from './dto/catalog.dto';

jest.mock('../../../generated/prisma/client', () => ({
  UserRole: { SUPER_ADMIN: 'SUPER_ADMIN' },
  PropertyFeatureContext: {
    PROPERTY: 'PROPERTY',
    DEVELOPMENT: 'DEVELOPMENT',
    DEVELOPMENT_TYPOLOGY: 'DEVELOPMENT_TYPOLOGY',
    BUILDING: 'BUILDING',
  },
  PropertyFeatureCategory: {
    GENERAL: 'GENERAL',
    SERVICE: 'SERVICE',
    ROOM: 'ROOM',
    AMENITY: 'AMENITY',
  },
  PropertyFeatureSelectionMode: { SINGLE: 'SINGLE', MULTIPLE: 'MULTIPLE' },
  PropertyType: { HOUSE: 'HOUSE' },
  Prisma: {
    TransactionIsolationLevel: { Serializable: 'Serializable' },
    PrismaClientKnownRequestError: class extends Error {},
  },
}));
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));

describe('G2 catalog protection', () => {
  const entity = {
    id: 'feature-1',
    name: 'Garaje',
    groupId: null,
    optionSetId: null,
    ruleState: 'LEGACY',
    synonyms: [],
    applicability: [],
  };
  const counts = {
    properties: 2,
    developments: 1,
    typologies: 0,
    assignments: 3,
    features: 0,
    optionSets: 0,
  };
  const update = jest.fn();
  const tx = {
    propertyFeature: { update },
    propertyFeatureGroup: { findUnique: jest.fn() },
  };
  const repo = {
    get: jest.fn().mockResolvedValue(entity),
    impact: jest.fn().mockResolvedValue(counts),
    db: {
      $transaction: jest.fn(
        async (operation: (client: typeof tx) => Promise<unknown>) =>
          operation(tx),
      ),
    },
  } as unknown as CatalogRepository;
  const service = new CatalogService(repo);

  beforeEach(() => jest.clearAllMocks());

  it('requires a fresh impact token before any update', async () => {
    await expect(
      service.update(
        'features',
        'feature-1',
        { name: 'Garage', impactToken: 'stale' },
        'su',
      ),
    ).rejects.toBeInstanceOf(PreconditionFailedException);
    expect(update).not.toHaveBeenCalled();
    await expect(
      service.update('features', 'feature-1', { name: 'Garage' }, 'su'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('keeps stable keys and rule state out of the write contract', async () => {
    await expect(
      service.create('types', { code: 'HOTEL', name: 'Hotel' }, 'su'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.update(
        'features',
        'feature-1',
        { slug: 'new', impactToken: 'any' },
        'su',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create(
        'features',
        {
          name: 'Feature',
          slug: 'feature',
          category: 'GENERAL',
          applicability: [
            { context: 'PROPERTY', propertyType: null, isActive: true },
          ],
        },
        'su',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts an actual transformed feature POST without selectionMode and rejects it when supplied', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });
    const input = {
      name: 'Tabla de planchar',
      slug: 'tabla-de-planchar',
      category: 'GENERAL',
      groupId: 'group-1',
    };
    const dto = (await pipe.transform(input, {
      type: 'body',
      metatype: CatalogWriteDto,
    })) as CatalogWriteDto;
    expect(Object.keys(dto)).toContain('selectionMode');
    expect(dto.selectionMode).toBeUndefined();
    const tx = {
      propertyFeatureGroup: {
        findUnique: jest.fn().mockResolvedValue({ id: 'group-1' }),
      },
      propertyFeature: {
        create: jest.fn().mockResolvedValue({ id: 'feature-2' }),
      },
      propertyCatalogChange: { create: jest.fn().mockResolvedValue({}) },
    };
    const createRepo = {
      db: {
        $transaction: jest.fn(
          async (operation: (client: typeof tx) => Promise<unknown>) =>
            operation(tx),
        ),
      },
      get: jest.fn().mockResolvedValue({
        id: 'feature-2',
        name: input.name,
        ruleState: 'LEGACY',
      }),
    } as unknown as CatalogRepository;
    const createService = new CatalogService(createRepo);
    await expect(
      createService.create('features', dto, 'su'),
    ).resolves.toMatchObject({ id: 'feature-2' });
    const createCall = tx.propertyFeature.create.mock.calls[0] as unknown as [
      { data: { ruleState: string } },
    ];
    expect(createCall[0].data.ruleState).toBe('LEGACY');
    const invalid = plainToInstance(CatalogWriteDto, {
      ...input,
      selectionMode: 'MULTIPLE',
    });
    await expect(
      createService.create('features', invalid, 'su'),
    ).rejects.toThrow('Campo no permitido: selectionMode');
    expect(tx.propertyFeature.create).toHaveBeenCalledTimes(1);
  });

  it('does not mistake absent DTO properties for submitted fields on every catalog level', () => {
    const cases = [
      ['types', { name: 'Casa', impactToken: 'token' }, false],
      [
        'subtypes',
        { name: 'Cabaña', code: 'CABANA', propertyTypes: ['HOUSE'] },
        true,
      ],
      ['groups', { name: 'Equipamiento', code: 'EQUIPAMIENTO' }, true],
      [
        'features',
        {
          name: 'Tabla de planchar',
          slug: 'tabla-de-planchar',
          category: 'GENERAL',
        },
        true,
      ],
      [
        'option-sets',
        {
          name: 'Cochera',
          code: 'COCHERA',
          groupId: 'group-1',
          selectionMode: 'MULTIPLE',
        },
        true,
      ],
    ] as const;
    for (const [level, input, creating] of cases) {
      expect(() =>
        service['validate'](
          level,
          plainToInstance(CatalogWriteDto, input),
          creating,
        ),
      ).not.toThrow();
      const edit = plainToInstance(CatalogWriteDto, {
        name: 'Nombre editado',
        impactToken: 'token',
      });
      expect(() => service['validate'](level, edit, false)).not.toThrow();
    }
    expect(() =>
      service['validate'](
        'features',
        plainToInstance(CatalogWriteDto, {
          name: 'Tabla',
          slug: 'tabla',
          category: 'GENERAL',
          selectionMode: 'MULTIPLE',
        }),
        true,
      ),
    ).toThrow('Campo no permitido: selectionMode');
  });

  it('separates authenticated reads from SU-only administration', () => {
    const adminGuards = Reflect.getMetadata(
      GUARDS_METADATA,
      CatalogAdminController,
    ) as unknown[];
    const readGuards = Reflect.getMetadata(
      GUARDS_METADATA,
      CatalogReadController,
    ) as unknown[];
    expect(adminGuards).toContain(GlobalGeoAdminGuard);
    expect(readGuards).not.toContain(GlobalGeoAdminGuard);
    expect(Reflect.getMetadata(ROLES_KEY, CatalogAdminController)).toEqual([
      'SUPER_ADMIN',
    ]);
    const guard = new GlobalGeoAdminGuard();
    const context = (role: string, tenantId: string | null) => ({
      switchToHttp: () => ({
        getRequest: () => ({ user: { role, tenantId } }),
      }),
    });
    expect(guard.canActivate(context('SUPER_ADMIN', null) as never)).toBe(true);
    expect(() =>
      guard.canActivate(context('SUPER_ADMIN', 'tenant-1') as never),
    ).toThrow();
    expect(() =>
      guard.canActivate(context('TENANT_ADMIN', 'tenant-1') as never),
    ).toThrow();
  });

  it('limits tenant reads to active catalog entries and keeps inactive records available to SU', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const readRepo = new CatalogRepository({
      propertyFeature: { findMany, count },
    } as never);
    const query = Object.assign(new CatalogQueryDto(), {
      context: 'PROPERTY',
      propertyType: 'HOUSE',
    });
    await readRepo.list('features', query, false);
    const tenantArgs = findMany.mock.calls[0] as unknown as [
      { where: Record<string, unknown> },
    ];
    expect(tenantArgs[0].where).toMatchObject({
      isActive: true,
      applicability: {
        some: { context: 'PROPERTY', propertyType: 'HOUSE', isActive: true },
      },
    });
    await readRepo.list('features', query, true);
    const adminArgs = findMany.mock.calls[1] as unknown as [
      { where: Record<string, unknown> },
    ];
    expect(adminArgs[0].where.isActive).toBeUndefined();
  });
});
