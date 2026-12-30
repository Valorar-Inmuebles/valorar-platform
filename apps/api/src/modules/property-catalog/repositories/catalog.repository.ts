import { Injectable } from '@nestjs/common';
import { Prisma, PropertyType } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  CatalogLevel,
  CatalogQueryDto,
  HistoryQueryDto,
} from '../dto/catalog.dto';

const featureRelations = {
  group: true,
  optionSet: true,
  synonyms: true,
  applicability: true,
} as const;

@Injectable()
export class CatalogRepository {
  constructor(readonly db: PrismaService) {}

  async list(level: CatalogLevel, query: CatalogQueryDto, admin: boolean) {
    const skip = (query.page - 1) * query.limit;
    const active = admin ? query.isActive : true;
    const q = query.q?.trim();
    const search = q
      ? { contains: q, mode: Prisma.QueryMode.insensitive }
      : undefined;
    if (level === 'types') {
      const where: Prisma.PropertyTypeCatalogWhereInput = {
        isActive: active,
        ...(search && {
          OR: [
            { label: search },
            {
              code: {
                in: Object.values(PropertyType).filter((c) =>
                  c.toLowerCase().includes(q!.toLowerCase()),
                ),
              },
            },
          ],
        }),
      };
      const [items, total] = await Promise.all([
        this.db.propertyTypeCatalog.findMany({
          where,
          skip,
          take: query.limit,
          orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
        }),
        this.db.propertyTypeCatalog.count({ where }),
      ]);
      return { items, total, page: query.page, limit: query.limit };
    }
    if (level === 'subtypes') {
      const where: Prisma.PropertySubtypeWhereInput = {
        isActive: active,
        ...(search && { OR: [{ name: search }, { code: search }] }),
        ...(query.propertyType && {
          types: { some: { propertyType: query.propertyType } },
        }),
      };
      const [items, total] = await Promise.all([
        this.db.propertySubtype.findMany({
          where,
          include: { types: true },
          skip,
          take: query.limit,
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        }),
        this.db.propertySubtype.count({ where }),
      ]);
      return { items, total, page: query.page, limit: query.limit };
    }
    if (level === 'groups') {
      const where: Prisma.PropertyFeatureGroupWhereInput = {
        isActive: active,
        ...(search && { OR: [{ name: search }, { code: search }] }),
      };
      const [items, total] = await Promise.all([
        this.db.propertyFeatureGroup.findMany({
          where,
          skip,
          take: query.limit,
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        }),
        this.db.propertyFeatureGroup.count({ where }),
      ]);
      return { items, total, page: query.page, limit: query.limit };
    }
    if (level === 'option-sets') {
      const where: Prisma.PropertyFeatureOptionSetWhereInput = {
        isActive: active,
        groupId: query.groupId,
        ...(search && { OR: [{ name: search }, { code: search }] }),
      };
      const [items, total] = await Promise.all([
        this.db.propertyFeatureOptionSet.findMany({
          where,
          include: { group: true },
          skip,
          take: query.limit,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
        this.db.propertyFeatureOptionSet.count({ where }),
      ]);
      return { items, total, page: query.page, limit: query.limit };
    }
    const where: Prisma.PropertyFeatureWhereInput = {
      isActive: active,
      groupId: query.groupId,
      optionSetId: query.optionSetId,
      category: query.category,
      ...(search && {
        OR: [
          { name: search },
          { slug: search },
          { synonyms: { some: { normalizedTerm: search } } },
        ],
      }),
      ...((query.propertyType || query.context) && {
        applicability: {
          some: {
            propertyType: query.propertyType,
            context: query.context,
            ...(admin ? {} : { isActive: true }),
          },
        },
      }),
    };
    const [items, total] = await Promise.all([
      this.db.propertyFeature.findMany({
        where,
        include: featureRelations,
        skip,
        take: query.limit,
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
      this.db.propertyFeature.count({ where }),
    ]);
    return { items, total, page: query.page, limit: query.limit };
  }

  async get(
    level: CatalogLevel,
    id: string,
    tx: Prisma.TransactionClient = this.db,
  ) {
    switch (level) {
      case 'types':
        return tx.propertyTypeCatalog.findUnique({
          where: { code: id as never },
        });
      case 'subtypes':
        return tx.propertySubtype.findUnique({
          where: { id },
          include: { types: true },
        });
      case 'groups':
        return tx.propertyFeatureGroup.findUnique({ where: { id } });
      case 'option-sets':
        return tx.propertyFeatureOptionSet.findUnique({
          where: { id },
          include: { group: true },
        });
      case 'features':
        return tx.propertyFeature.findUnique({
          where: { id },
          include: featureRelations,
        });
    }
  }

  async impact(
    level: CatalogLevel,
    id: string,
    tx: Prisma.TransactionClient = this.db,
  ) {
    if (level === 'types') {
      const [properties, subtypes, applicability] = await Promise.all([
        tx.property.count({ where: { propertyType: id as never } }),
        tx.propertySubtypeType.count({ where: { propertyType: id as never } }),
        tx.propertyFeatureApplicability.count({
          where: { propertyType: id as never },
        }),
      ]);
      return {
        properties,
        developments: 0,
        typologies: 0,
        assignments: 0,
        subtypes,
        applicability,
      };
    }
    if (level === 'subtypes') {
      const [properties, types] = await Promise.all([
        tx.property.count({ where: { subtypeId: id } }),
        tx.propertySubtypeType.count({ where: { subtypeId: id } }),
      ]);
      return {
        properties,
        developments: 0,
        typologies: 0,
        assignments: 0,
        types,
      };
    }
    const featureIds =
      level === 'features'
        ? [id]
        : (
            await tx.propertyFeature.findMany({
              where: level === 'groups' ? { groupId: id } : { optionSetId: id },
              select: { id: true },
            })
          ).map((item) => item.id);
    const [properties, developments, typologies, options] = await Promise.all([
      tx.propertyFeatureAssignment.count({
        where: { featureId: { in: featureIds } },
      }),
      tx.developmentFeatureAssignment.count({
        where: { featureId: { in: featureIds } },
      }),
      tx.developmentTypologyFeatureAssignment.count({
        where: { featureId: { in: featureIds } },
      }),
      level === 'groups'
        ? tx.propertyFeatureOptionSet.count({ where: { groupId: id } })
        : Promise.resolve(0),
    ]);
    return {
      properties,
      developments,
      typologies,
      assignments: properties + developments + typologies,
      features: level === 'features' ? 0 : featureIds.length,
      optionSets: options,
    };
  }

  async history(query: HistoryQueryDto) {
    const where = { entityKind: query.level, entityId: query.entityId };
    const [items, total] = await Promise.all([
      this.db.propertyCatalogChange.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        select: {
          id: true,
          entityKind: true,
          entityId: true,
          action: true,
          actorUserId: true,
          before: true,
          after: true,
          createdAt: true,
        },
      }),
      this.db.propertyCatalogChange.count({ where }),
    ]);
    return { items, total, page: query.page, limit: query.limit };
  }
}
