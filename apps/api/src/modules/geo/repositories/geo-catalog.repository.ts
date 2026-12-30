import { Injectable } from '@nestjs/common';
import { createSearch } from '@repo/geo-text';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { GeoRepository } from './geo.repository';
import {
  GeoCatalogLevel,
  GeoCatalogQueryDto,
} from '../dto/geo-catalog-query.dto';

const cabaBarrios = {
  where: { catalogStatus: 'V2_SELECTABLE' as const },
  select: { name: true },
  orderBy: [{ name: 'asc' as const }, { id: 'asc' as const }],
};

function comunaNumber(name: string): number {
  const match = /^comuna\s+(\d+)$/i.exec(name.trim());
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
}

function sortCommunes<T extends { name: string; id: string }>(
  items: T[],
  direction: 'asc' | 'desc',
): T[] {
  const factor = direction === 'desc' ? -1 : 1;
  return items.sort(
    (a, b) =>
      factor *
      (comunaNumber(a.name) - comunaNumber(b.name) ||
        a.name.localeCompare(b.name, 'es-AR', { numeric: true }) ||
        a.id.localeCompare(b.id)),
  );
}

function communeSearch(normalized: string): Prisma.DepartmentWhereInput {
  if (!normalized) return {};
  const number = /^(?:comuna\s*)?(\d+)$/i.exec(normalized);
  return {
    OR: [
      number
        ? {
            name: {
              equals: `Comuna ${Number(number[1])}`,
              mode: 'insensitive',
            },
          }
        : { search: { contains: normalized, mode: 'insensitive' } },
      {
        localities: {
          some: {
            catalogStatus: 'V2_SELECTABLE',
            search: { contains: normalized, mode: 'insensitive' },
          },
        },
      },
    ],
  };
}

@Injectable()
export class GeoCatalogRepository {
  constructor(
    private readonly db: PrismaService,
    private readonly geo: GeoRepository,
  ) {}

  async list(level: GeoCatalogLevel, query: GeoCatalogQueryDto) {
    const ready = await this.geo.hasLifecycle();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const normalized = query.q?.trim() ? createSearch(query.q) : '';
    const search = normalized
      ? { search: { contains: normalized, mode: 'insensitive' as const } }
      : {};
    const orderBy = [
      { [query.sort ?? 'name']: query.direction ?? 'asc' },
      { id: 'asc' as const },
    ];
    const parent = query.parentId?.trim();
    const caba = Boolean(
      query.provinceId &&
      (
        await this.db.province.findUnique({
          where: { id: query.provinceId },
          select: { isoCode: true },
        })
      )?.isoCode === 'AR-C',
    );
    let items: Array<{
      id: string;
      name: string;
      slug: string;
      createdAt: Date;
      [key: string]: unknown;
    }>;
    let total: number;
    switch (level) {
      case 'countries': {
        const where: Prisma.CountryWhereInput = search;
        [total, items] = await Promise.all([
          this.db.country.count({ where }),
          this.db.country.findMany({
            where,
            orderBy,
            skip,
            take: limit,
            select: {
              id: true,
              name: true,
              slug: true,
              iso2: true,
              createdAt: true,
            },
          }),
        ]);
        break;
      }
      case 'provinces': {
        const where: Prisma.ProvinceWhereInput = {
          ...search,
          ...(parent || query.countryId
            ? { countryId: parent || query.countryId }
            : {}),
        };
        [total, items] = await Promise.all([
          this.db.province.count({ where }),
          this.db.province.findMany({
            where,
            orderBy,
            skip,
            take: limit,
            select: {
              id: true,
              name: true,
              slug: true,
              isoCode: true,
              countryId: true,
              createdAt: true,
              country: { select: { name: true } },
            },
          }),
        ]);
        break;
      }
      case 'departments': {
        const where: Prisma.DepartmentWhereInput = {
          ...(caba ? communeSearch(normalized) : search),
          ...(caba
            ? { provinceId: query.provinceId }
            : parent
              ? { provinceId: parent }
              : {}),
          ...(query.countryId
            ? { province: { countryId: query.countryId } }
            : {}),
        };
        if (caba && query.sort !== 'createdAt') {
          const communes = await this.db.department.findMany({
            where,
            select: {
              id: true,
              name: true,
              slug: true,
              provinceId: true,
              kind: true,
              isActive: true,
              createdAt: true,
              province: { select: { name: true } },
              localities: cabaBarrios,
            },
          });
          total = communes.length;
          items = sortCommunes(communes, query.direction ?? 'asc').slice(
            skip,
            skip + limit,
          );
          break;
        }
        [total, items] = await Promise.all([
          this.db.department.count({ where }),
          this.db.department.findMany({
            where,
            orderBy,
            skip,
            take: limit,
            select: {
              id: true,
              name: true,
              slug: true,
              provinceId: true,
              kind: true,
              isActive: true,
              createdAt: true,
              province: { select: { name: true } },
              ...(caba ? { localities: cabaBarrios } : {}),
            },
          }),
        ]);
        break;
      }
      case 'localities': {
        const where: Prisma.LocalityWhereInput = {
          ...search,
          ...(query.provinceId ? { provinceId: query.provinceId } : {}),
          ...(query.countryId
            ? { province: { countryId: query.countryId } }
            : {}),
          ...(parent
            ? query.catalog === 'V1'
              ? { provinceId: parent }
              : { departmentId: parent }
            : {}),
          catalogStatus:
            query.catalog === 'V1' ? 'LEGACY_PENDING' : 'V2_SELECTABLE',
        };
        [total, items] = await Promise.all([
          this.db.locality.count({ where }),
          this.db.locality.findMany({
            where,
            orderBy,
            skip,
            take: limit,
            select: {
              id: true,
              name: true,
              slug: true,
              provinceId: true,
              departmentId: true,
              postalCode: true,
              catalogStatus: true,
              ...(ready ? { isActive: true } : {}),
              createdAt: true,
              department: { select: { name: true } },
              province: { select: { name: true } },
            },
          }),
        ]);
        break;
      }
      case 'neighborhoods': {
        if (caba) {
          const where: Prisma.LocalityWhereInput = {
            ...search,
            provinceId: query.provinceId,
            ...(query.countryId
              ? { province: { countryId: query.countryId } }
              : {}),
            ...(parent ? { departmentId: parent } : {}),
            catalogStatus: 'V2_SELECTABLE',
          };
          [total, items] = await Promise.all([
            this.db.locality.count({ where }),
            this.db.locality.findMany({
              where,
              orderBy,
              skip,
              take: limit,
              select: {
                id: true,
                name: true,
                slug: true,
                createdAt: true,
                postalCode: true,
                catalogStatus: true,
                ...(ready ? { isActive: true } : {}),
                province: { select: { name: true } },
                department: { select: { name: true } },
              },
            }),
          ]);
          break;
        }
        const where: Prisma.NeighborhoodWhereInput = {
          ...search,
          ...(parent ? { localityId: parent } : {}),
          ...(query.provinceId || query.countryId
            ? {
                locality: {
                  ...(query.provinceId ? { provinceId: query.provinceId } : {}),
                  ...(query.countryId
                    ? { province: { countryId: query.countryId } }
                    : {}),
                  catalogStatus: 'V2_SELECTABLE',
                },
              }
            : {}),
        };
        [total, items] = await Promise.all([
          this.db.neighborhood.count({ where }),
          this.db.neighborhood.findMany({
            where,
            orderBy,
            skip,
            take: limit,
            select: {
              id: true,
              name: true,
              slug: true,
              localityId: true,
              ...(ready ? { isActive: true } : {}),
              createdAt: true,
              locality: {
                select: { name: true, province: { select: { name: true } } },
              },
            },
          }),
        ]);
        break;
      }
      case 'subneighborhoods': {
        if (caba) {
          const where: Prisma.NeighborhoodWhereInput = {
            ...search,
            locality: {
              provinceId: query.provinceId,
              ...(query.countryId
                ? { province: { countryId: query.countryId } }
                : {}),
              catalogStatus: 'V2_SELECTABLE',
            },
            ...(parent ? { localityId: parent } : {}),
          };
          [total, items] = await Promise.all([
            this.db.neighborhood.count({ where }),
            this.db.neighborhood.findMany({
              where,
              orderBy,
              skip,
              take: limit,
              select: {
                id: true,
                name: true,
                slug: true,
                ...(ready ? { isActive: true } : {}),
                createdAt: true,
                locality: {
                  select: { name: true, province: { select: { name: true } } },
                },
              },
            }),
          ]);
          break;
        }
        const where: Prisma.SubNeighborhoodWhereInput = {
          ...search,
          ...(parent ? { neighborhoodId: parent } : {}),
          ...(query.provinceId || query.countryId
            ? {
                neighborhood: {
                  locality: {
                    ...(query.provinceId
                      ? { provinceId: query.provinceId }
                      : {}),
                    ...(query.countryId
                      ? { province: { countryId: query.countryId } }
                      : {}),
                  },
                },
              }
            : {}),
        };
        [total, items] = await Promise.all([
          this.db.subNeighborhood.count({ where }),
          this.db.subNeighborhood.findMany({
            where,
            orderBy,
            skip,
            take: limit,
            select: {
              id: true,
              name: true,
              slug: true,
              neighborhoodId: true,
              isActive: true,
              createdAt: true,
              neighborhood: { select: { name: true } },
            },
          }),
        ]);
        break;
      }
    }
    const fk =
      caba && level === 'neighborhoods'
        ? 'localityId'
        : caba && level === 'subneighborhoods'
          ? 'neighborhoodId'
          : (
              {
                countries: 'countryId',
                provinces: 'provinceId',
                departments: 'departmentId',
                localities: 'localityId',
                neighborhoods: 'neighborhoodId',
                subneighborhoods: 'subNeighborhoodId',
              } as const
            )[level];
    const sources = items.length
      ? await this.db.geoCorrespondence.findMany({
          where: { [fk]: { in: items.map((item) => item.id) } },
          select: {
            countryId: true,
            provinceId: true,
            departmentId: true,
            localityId: true,
            neighborhoodId: true,
            subNeighborhoodId: true,
            status: true,
            relation: true,
            externalRecord: { select: { source: true } },
          },
        })
      : [];
    return {
      page,
      limit,
      total,
      items: items.map((item) => ({
        ...item,
        provenance: sources
          .filter((source) => source[fk] === item.id)
          .map((source) => ({
            source: source.externalRecord.source,
            status: source.status,
            relation: source.relation,
          })),
      })),
    };
  }

  async options(level: GeoCatalogLevel, parentId: string, q: string) {
    const ready = await this.geo.hasLifecycle();
    const search = createSearch(q);
    const where = search
      ? { search: { contains: search, mode: 'insensitive' as const } }
      : {};
    const select = { id: true, name: true } as const;
    const orderBy = [{ name: 'asc' as const }, { id: 'asc' as const }];
    switch (level) {
      case 'countries':
        return this.db.country.findMany({ where, select, orderBy, take: 50 });
      case 'provinces':
        return this.db.province.findMany({
          where: { ...where, countryId: parentId },
          select,
          orderBy,
          take: 50,
        });
      case 'departments': {
        const caba =
          (
            await this.db.province.findUnique({
              where: { id: parentId },
              select: { isoCode: true },
            })
          )?.isoCode === 'AR-C';
        if (caba) {
          const communes = await this.db.department.findMany({
            where: {
              ...communeSearch(search),
              provinceId: parentId,
              isActive: true,
            },
            select: { ...select, localities: cabaBarrios },
          });
          return sortCommunes(communes, 'asc').slice(0, 50);
        }
        return this.db.department.findMany({
          where: { ...where, provinceId: parentId, isActive: true },
          select,
          orderBy,
          take: 50,
        });
      }
      case 'localities':
        return this.db.locality.findMany({
          where: {
            ...where,
            departmentId: parentId,
            catalogStatus: 'V2_SELECTABLE',
            department: { isActive: true },
            ...(ready ? { isActive: true } : {}),
          },
          select,
          orderBy,
          take: 50,
        });
      case 'neighborhoods':
        return this.db.neighborhood.findMany({
          where: {
            ...where,
            localityId: parentId,
            locality: {
              catalogStatus: 'V2_SELECTABLE',
              department: { isActive: true },
              ...(ready ? { isActive: true } : {}),
            },
            ...(ready ? { isActive: true } : {}),
          },
          select,
          orderBy,
          take: 50,
        });
      case 'subneighborhoods':
        return this.db.subNeighborhood.findMany({
          where: {
            ...where,
            neighborhoodId: parentId,
            isActive: true,
            neighborhood: {
              locality: {
                catalogStatus: 'V2_SELECTABLE',
                department: { isActive: true },
                ...(ready ? { isActive: true } : {}),
              },
              ...(ready ? { isActive: true } : {}),
            },
          },
          select,
          orderBy,
          take: 50,
        });
    }
  }

  async impact(level: GeoCatalogLevel, id: string) {
    const locality =
      level === 'localities'
        ? { localityId: id }
        : level === 'departments'
          ? { locality: { departmentId: id } }
          : level === 'provinces'
            ? { provinceId: id }
            : level === 'countries'
              ? { countryId: id }
              : {};
    const linked =
      level === 'neighborhoods'
        ? { neighborhoodId: id }
        : level === 'subneighborhoods'
          ? { subNeighborhoodId: id }
          : locality;
    const contract: Prisma.RentalContractWhereInput | null =
      level === 'subneighborhoods'
        ? null
        : level === 'neighborhoods'
          ? { propertyNeighborhoodId: id }
          : level === 'localities'
            ? { propertyLocalityId: id }
            : level === 'departments'
              ? { propertyLocality: { departmentId: id } }
              : level === 'provinces'
                ? { propertyProvinceId: id }
                : { propertyCountryId: id };
    const child =
      level === 'countries'
        ? this.db.province.count({ where: { countryId: id } })
        : level === 'provinces'
          ? this.db.department.count({ where: { provinceId: id } })
          : level === 'departments'
            ? this.db.locality.count({ where: { departmentId: id } })
            : level === 'localities'
              ? this.db.neighborhood.count({ where: { localityId: id } })
              : level === 'neighborhoods'
                ? this.db.subNeighborhood.count({
                    where: { neighborhoodId: id },
                  })
                : Promise.resolve(0);
    const [dependents, properties, developments, contracts] = await Promise.all(
      [
        child,
        this.db.property.count({ where: linked }),
        this.db.development.count({ where: linked }),
        contract
          ? this.db.rentalContract.count({ where: contract })
          : Promise.resolve(0),
      ],
    );
    return { dependents, properties, developments, contracts };
  }
}
