import { Injectable } from '@nestjs/common';
import { createSearch } from '@repo/geo-text';
import {
  Country,
  Locality,
  Neighborhood,
  Prisma,
  Province,
} from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

export type SearchLocalitiesParams = {
  provinceId?: string;
  search?: string;
  limit?: number;
};

@Injectable()
export class GeoRepository {
  constructor(private readonly prisma: PrismaService) {}

  private lifecycleState: { ready: boolean; until: number } | null = null;

  async hasLifecycle(): Promise<boolean> {
    if (this.lifecycleState && this.lifecycleState.until > Date.now())
      return this.lifecycleState.ready;
    const rows = await this.prisma.$queryRaw<Array<{ ready: boolean }>>`
      SELECT (EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Locality' AND column_name = 'isActive')
        AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Neighborhood' AND column_name = 'isActive')
        AND to_regclass('public."GeoCatalogOperation"') IS NOT NULL) AS ready`;
    const ready = rows[0]?.ready === true;
    this.lifecycleState = { ready, until: Date.now() + 5000 };
    return ready;
  }

  private localityFields(ready: boolean) {
    return {
      id: true,
      provinceId: true,
      departmentId: true,
      catalogStatus: true,
      legacyVisible: true,
      name: true,
      postalCode: true,
      slug: true,
      search: true,
      createdAt: true,
      updatedAt: true,
      ...(ready ? { isActive: true } : {}),
    } as const;
  }

  private neighborhoodFields(ready: boolean) {
    return {
      id: true,
      localityId: true,
      name: true,
      slug: true,
      search: true,
      createdAt: true,
      updatedAt: true,
      ...(ready ? { isActive: true } : {}),
    } as const;
  }

  findCountries(): Promise<Country[]> {
    return this.prisma.country.findMany({
      orderBy: { name: 'asc' },
    });
  }

  findCountryById(id: string): Promise<Country | null> {
    return this.prisma.country.findUnique({
      where: { id },
    });
  }

  findCountryByIso2(iso2: string): Promise<Country | null> {
    return this.prisma.country.findUnique({
      where: { iso2: iso2.toUpperCase() },
    });
  }

  findProvinces(): Promise<Province[]> {
    return this.prisma.province.findMany({
      orderBy: { name: 'asc' },
    });
  }

  findProvinceById(id: string): Promise<Province | null> {
    return this.prisma.province.findUnique({
      where: { id },
    });
  }

  async findLocalitiesByProvinceId(
    provinceId: string,
    search?: string,
    limit = 50,
  ): Promise<Locality[]> {
    const normalizedSearch = search ? createSearch(search) : undefined;
    const ready = await this.hasLifecycle();
    const where: Prisma.LocalityWhereInput = {
      provinceId,
      legacyVisible: true,
      OR: [{ departmentId: null }, { department: { isActive: true } }],
      ...(ready ? { isActive: true } : {}),
      ...(normalizedSearch
        ? {
            search: { contains: normalizedSearch, mode: 'insensitive' },
          }
        : {}),
    };

    const items = await this.prisma.locality.findMany({
      where,
      select: this.localityFields(ready),
      orderBy: { name: 'asc' },
      take: limit,
    });
    return items;
  }

  async searchLocalities(params: SearchLocalitiesParams): Promise<
    Array<
      Locality & {
        province: Pick<Province, 'id' | 'name' | 'slug'>;
      }
    >
  > {
    const { provinceId, search, limit = 20 } = params;

    if (!search?.trim()) {
      return [];
    }

    const normalizedSearch = createSearch(search);

    const ready = await this.hasLifecycle();
    const items = await this.prisma.locality.findMany({
      where: {
        ...(provinceId ? { provinceId } : {}),
        legacyVisible: true,
        OR: [{ departmentId: null }, { department: { isActive: true } }],
        ...(ready ? { isActive: true } : {}),
        search: { contains: normalizedSearch, mode: 'insensitive' },
      },
      select: {
        ...this.localityFields(ready),
        province: {
          select: { id: true, name: true, slug: true },
        },
      },
      orderBy: [{ province: { name: 'asc' } }, { name: 'asc' }],
      take: limit,
    });
    return items;
  }

  async findLocalityById(id: string): Promise<Locality | null> {
    const ready = await this.hasLifecycle();
    const item = await this.prisma.locality.findUnique({
      where: { id },
      select: this.localityFields(ready),
    });
    return item;
  }

  /** V2 uses only approved options under an accredited department; V1 queries stay unchanged. */
  findV2Departments(provinceId: string) {
    return this.prisma.department.findMany({
      where: { provinceId, isActive: true },
      select: {
        id: true,
        provinceId: true,
        name: true,
        slug: true,
        kind: true,
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  async findV2Localities(departmentId: string, search?: string, limit = 50) {
    const ready = await this.hasLifecycle();
    const normalized = search ? createSearch(search) : undefined;
    return this.prisma.locality.findMany({
      where: {
        departmentId,
        catalogStatus: 'V2_SELECTABLE',
        department: { isActive: true },
        ...(ready ? { isActive: true } : {}),
        ...(normalized
          ? { search: { contains: normalized, mode: 'insensitive' as const } }
          : {}),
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
      take: limit,
    });
  }

  async findV2CabaNeighborhoods(provinceId: string) {
    const ready = await this.hasLifecycle();
    return this.prisma.locality.findMany({
      where: {
        provinceId,
        catalogStatus: 'V2_SELECTABLE',
        ...(ready ? { isActive: true } : {}),
        department: { provinceId, kind: 'COMMUNE', isActive: true },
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
  }

  async findV2LocalityById(id: string) {
    const ready = await this.hasLifecycle();
    return this.prisma.locality.findFirst({
      where: {
        id,
        catalogStatus: 'V2_SELECTABLE',
        departmentId: { not: null },
        department: { isActive: true },
        ...(ready ? { isActive: true } : {}),
      },
      select: { id: true, name: true, provinceId: true, departmentId: true },
    });
  }

  async findV2Neighborhoods(localityId: string, search?: string, limit = 50) {
    const ready = await this.hasLifecycle();
    const normalized = search ? createSearch(search) : undefined;
    return this.prisma.neighborhood.findMany({
      where: {
        localityId,
        locality: {
          catalogStatus: 'V2_SELECTABLE',
          department: { isActive: true },
          ...(ready ? { isActive: true } : {}),
        },
        ...(ready ? { isActive: true } : {}),
        ...(normalized
          ? { search: { contains: normalized, mode: 'insensitive' as const } }
          : {}),
      },
      select: { id: true, localityId: true, name: true, slug: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  findDepartmentById(id: string) {
    return this.prisma.department.findUnique({
      where: { id },
      select: { id: true, provinceId: true, isActive: true },
    });
  }

  async findNeighborhoodsByLocalityId(
    localityId: string,
    search?: string,
    limit = 50,
  ): Promise<Neighborhood[]> {
    const normalizedSearch = search ? createSearch(search) : undefined;
    const ready = await this.hasLifecycle();
    const where: Prisma.NeighborhoodWhereInput = {
      localityId,
      locality: {
        OR: [{ departmentId: null }, { department: { isActive: true } }],
        ...(ready ? { isActive: true } : {}),
      },
      ...(ready ? { isActive: true } : {}),
      ...(normalizedSearch
        ? {
            search: { contains: normalizedSearch, mode: 'insensitive' },
          }
        : {}),
    };

    const items = await this.prisma.neighborhood.findMany({
      where,
      select: this.neighborhoodFields(ready),
      orderBy: { name: 'asc' },
      take: limit,
    });
    return items;
  }

  async findNeighborhoodById(id: string): Promise<Neighborhood | null> {
    const ready = await this.hasLifecycle();
    const item = await this.prisma.neighborhood.findUnique({
      where: { id },
      select: this.neighborhoodFields(ready),
    });
    return item;
  }

  findSubNeighborhoodById(id: string) {
    return this.prisma.subNeighborhood.findUnique({ where: { id } });
  }

  async findV2SubNeighborhoods(
    neighborhoodId: string,
    search?: string,
    limit = 50,
  ) {
    const ready = await this.hasLifecycle();
    const normalized = search ? createSearch(search) : undefined;
    return this.prisma.subNeighborhood.findMany({
      where: {
        neighborhoodId,
        isActive: true,
        neighborhood: {
          locality: {
            catalogStatus: 'V2_SELECTABLE',
            department: { isActive: true },
            ...(ready ? { isActive: true } : {}),
          },
          ...(ready ? { isActive: true } : {}),
        },
        ...(normalized
          ? { search: { contains: normalized, mode: 'insensitive' as const } }
          : {}),
      },
      select: { id: true, neighborhoodId: true, name: true, slug: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }
}
