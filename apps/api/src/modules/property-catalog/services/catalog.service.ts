import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  PreconditionFailedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  Prisma,
  PropertyFeatureContext,
  PropertyType,
} from '../../../../generated/prisma/client';
import { CatalogLevel, CatalogWriteDto } from '../dto/catalog.dto';
import { CatalogRepository } from '../repositories/catalog.repository';

type Tx = Prisma.TransactionClient;
const codePattern = /^[A-Z][A-Z0-9_]{1,99}$/;

@Injectable()
export class CatalogService {
  constructor(private readonly repo: CatalogRepository) {}

  private token(value: unknown) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }

  async impact(level: CatalogLevel, id: string) {
    const entity = await this.repo.get(level, id);
    if (!entity) throw new NotFoundException('Elemento no encontrado');
    const counts = await this.repo.impact(level, id);
    return { ...counts, impactToken: this.token({ entity, counts }) };
  }

  private validate(level: CatalogLevel, dto: CatalogWriteDto, create: boolean) {
    if (
      !create &&
      (dto.code !== undefined ||
        dto.slug !== undefined ||
        dto.category !== undefined ||
        dto.selectionMode !== undefined)
    )
      throw new BadRequestException(
        'Las claves y categorías históricas no se pueden modificar',
      );
    if (level === 'types' && create)
      throw new BadRequestException(
        'Los tipos principales sólo se incorporan por release',
      );
    const allowed: Record<CatalogLevel, string[]> = {
      types: ['name', 'sortOrder', 'isActive', 'impactToken'],
      subtypes: [
        'code',
        'name',
        'sortOrder',
        'isActive',
        'propertyTypes',
        'impactToken',
      ],
      groups: ['code', 'name', 'sortOrder', 'isActive', 'impactToken'],
      features: [
        'slug',
        'name',
        'category',
        'sortOrder',
        'isActive',
        'isFilterable',
        'groupId',
        'optionSetId',
        'synonyms',
        'applicability',
        'impactToken',
      ],
      'option-sets': [
        'code',
        'name',
        'groupId',
        'selectionMode',
        'isActive',
        'impactToken',
      ],
    };
    // ValidationPipe transforms the JSON into a DTO instance whose declared
    // optional fields are enumerable even when absent from the request.
    for (const [key, value] of Object.entries(dto))
      if (value !== undefined && !allowed[level].includes(key))
        throw new BadRequestException(`Campo no permitido: ${key}`);
    if (create) {
      if (!dto.name?.trim() || (level === 'features' ? !dto.slug : !dto.code))
        throw new BadRequestException(
          'Nombre e identificador son obligatorios',
        );
      if (level !== 'features' && !codePattern.test(dto.code!))
        throw new BadRequestException('Código inválido');
      if (
        level === 'features' &&
        (!/^[a-z][a-z0-9-]{1,99}$/.test(dto.slug!) || !dto.category)
      )
        throw new BadRequestException('Slug o categoría inválidos');
      if (level === 'option-sets' && (!dto.groupId || !dto.selectionMode))
        throw new BadRequestException('Grupo y selección son obligatorios');
    }
    if (dto.name !== undefined && !dto.name.trim())
      throw new BadRequestException('Nombre vacío');
    if (
      dto.synonyms &&
      (dto.synonyms.length > 30 ||
        dto.synonyms.some(
          (term) => term.trim().length < 2 || term.length > 100,
        ))
    )
      throw new BadRequestException('Sinónimos inválidos');
    if (dto.applicability && dto.applicability.length > 100)
      throw new BadRequestException('Demasiadas reglas');
    const keys = new Set<string>();
    for (const row of dto.applicability ?? []) {
      if (
        !row ||
        !Object.values(PropertyFeatureContext).includes(row.context) ||
        typeof row.isActive !== 'boolean'
      )
        throw new BadRequestException('Aplicabilidad inválida');
      if (
        (row.context === 'PROPERTY' && !row.propertyType) ||
        (row.context !== 'PROPERTY' && row.propertyType)
      )
        throw new BadRequestException('Tipo incompatible con el contexto');
      const key = `${row.context}:${row.propertyType ?? ''}`;
      if (keys.has(key))
        throw new BadRequestException('Aplicabilidad duplicada');
      keys.add(key);
    }
  }

  private async verifyRelations(
    level: CatalogLevel,
    dto: CatalogWriteDto,
    tx: Tx,
    current?: { groupId?: string | null },
  ) {
    if (
      dto.propertyTypes?.some(
        (type) => !Object.values(PropertyType).includes(type),
      )
    )
      throw new BadRequestException('Tipo inválido');
    if (level !== 'features' && level !== 'option-sets') return;
    const groupId = dto.groupId === undefined ? current?.groupId : dto.groupId;
    if (
      groupId &&
      !(await tx.propertyFeatureGroup.findUnique({ where: { id: groupId } }))
    )
      throw new BadRequestException('Grupo inexistente');
    if (level === 'features') {
      const setId = dto.optionSetId;
      if (setId) {
        const set = await tx.propertyFeatureOptionSet.findUnique({
          where: { id: setId },
        });
        if (!set || !groupId || set.groupId !== groupId)
          throw new BadRequestException(
            'El conjunto debe pertenecer al mismo grupo',
          );
      }
    }
  }

  private async audit(
    tx: Tx,
    level: CatalogLevel,
    id: string,
    action: string,
    actorUserId: string,
    before: unknown,
    after: unknown,
  ) {
    await tx.propertyCatalogChange.create({
      data: {
        entityKind: level,
        entityId: id,
        action,
        actorUserId,
        before: before as Prisma.InputJsonValue,
        after: after as Prisma.InputJsonValue,
      },
    });
  }

  async create(level: CatalogLevel, dto: CatalogWriteDto, actorUserId: string) {
    this.validate(level, dto, true);
    try {
      return await this.repo.db.$transaction(
        async (tx) => {
          await this.verifyRelations(level, dto, tx);
          const name = dto.name!.trim();
          let id: string;
          if (level === 'subtypes') {
            const row = await tx.propertySubtype.create({
              data: {
                code: dto.code!,
                name,
                sortOrder: dto.sortOrder ?? 0,
                isActive: dto.isActive ?? true,
                types: {
                  create: (dto.propertyTypes ?? []).map((propertyType) => ({
                    propertyType,
                  })),
                },
              },
            });
            id = row.id;
          } else if (level === 'groups') {
            const row = await tx.propertyFeatureGroup.create({
              data: {
                code: dto.code!,
                name,
                sortOrder: dto.sortOrder ?? 0,
                isActive: dto.isActive ?? true,
              },
            });
            id = row.id;
          } else if (level === 'option-sets') {
            const row = await tx.propertyFeatureOptionSet.create({
              data: {
                code: dto.code!,
                name,
                groupId: dto.groupId!,
                selectionMode: dto.selectionMode!,
                isActive: dto.isActive ?? true,
              },
            });
            id = row.id;
          } else if (level === 'features') {
            const row = await tx.propertyFeature.create({
              data: {
                slug: dto.slug!,
                name,
                category: dto.category!,
                sortOrder: dto.sortOrder ?? 0,
                isActive: dto.isActive ?? true,
                isFilterable: dto.isFilterable ?? false,
                groupId: dto.groupId ?? null,
                optionSetId: dto.optionSetId ?? null,
                ruleState: 'LEGACY',
              },
            });
            id = row.id;
            await this.updateFeatureRelations(tx, id, dto);
          } else
            throw new BadRequestException(
              'No se pueden crear tipos principales',
            );
          const after = await this.repo.get(level, id, tx);
          await this.audit(tx, level, id, 'CREATE', actorUserId, null, after);
          return after;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      this.translate(error);
    }
  }

  private async updateFeatureRelations(
    tx: Tx,
    id: string,
    dto: CatalogWriteDto,
  ) {
    if (dto.synonyms) {
      const normalized = dto.synonyms.map((term) =>
        term.trim().toLocaleLowerCase('es'),
      );
      if (new Set(normalized).size !== normalized.length)
        throw new BadRequestException('Sinónimos duplicados');
      const existing = await tx.propertyFeatureSynonym.findMany({
        where: { featureId: id },
      });
      if (existing.some((row) => !normalized.includes(row.normalizedTerm)))
        throw new BadRequestException(
          'No se pueden retirar sinónimos históricos en esta etapa',
        );
      const collisions = await tx.propertyFeatureSynonym.count({
        where: {
          featureId: { not: id },
          normalizedTerm: { in: normalized },
          feature: { isActive: true },
        },
      });
      if (collisions)
        throw new ConflictException(
          'Un sinónimo ya identifica otra característica activa',
        );
      await tx.propertyFeatureSynonym.createMany({
        data: dto.synonyms
          .filter(
            (_, index) =>
              !existing.some((row) => row.normalizedTerm === normalized[index]),
          )
          .map((term) => ({
            featureId: id,
            term: term.trim(),
            normalizedTerm: term.trim().toLocaleLowerCase('es'),
          })),
      });
    }
    if (dto.applicability) {
      // Retain row identities; toggling applicability is metadata only while ruleState stays LEGACY.
      const existing = await tx.propertyFeatureApplicability.findMany({
        where: { featureId: id },
      });
      for (const row of dto.applicability) {
        const found = existing.find(
          (item) =>
            item.context === row.context &&
            item.propertyType === (row.propertyType ?? null),
        );
        if (found)
          await tx.propertyFeatureApplicability.update({
            where: { id: found.id },
            data: { isActive: row.isActive },
          });
        else
          await tx.propertyFeatureApplicability.create({
            data: {
              featureId: id,
              context: row.context,
              propertyType: row.propertyType ?? null,
              isActive: row.isActive,
            },
          });
      }
      for (const row of existing)
        if (
          !dto.applicability.some(
            (item) =>
              item.context === row.context &&
              (item.propertyType ?? null) === row.propertyType,
          )
        )
          await tx.propertyFeatureApplicability.update({
            where: { id: row.id },
            data: { isActive: false },
          });
    }
  }

  async update(
    level: CatalogLevel,
    id: string,
    dto: CatalogWriteDto,
    actorUserId: string,
  ) {
    this.validate(level, dto, false);
    if (!dto.impactToken)
      throw new BadRequestException('Consultá el impacto antes de guardar');
    try {
      return await this.repo.db.$transaction(
        async (tx) => {
          const before = await this.repo.get(level, id, tx);
          if (!before) throw new NotFoundException('Elemento no encontrado');
          const counts = await this.repo.impact(level, id, tx);
          if (dto.impactToken !== this.token({ entity: before, counts }))
            throw new PreconditionFailedException(
              'El catálogo o su impacto cambiaron; actualizá el impacto',
            );
          await this.verifyRelations(
            level,
            dto,
            tx,
            'groupId' in before ? before : undefined,
          );
          const common = {
            ...(dto.name !== undefined && { name: dto.name.trim() }),
            ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
            ...(dto.isActive !== undefined && { isActive: dto.isActive }),
          };
          if (level === 'types')
            await tx.propertyTypeCatalog.update({
              where: { code: id as PropertyType },
              data: {
                label: dto.name?.trim(),
                sortOrder: dto.sortOrder,
                isActive: dto.isActive,
              },
            });
          if (level === 'subtypes') {
            await tx.propertySubtype.update({ where: { id }, data: common });
            if (dto.propertyTypes) {
              const current = (
                before as unknown as {
                  types: Array<{ propertyType: PropertyType }>;
                }
              ).types.map((row) => row.propertyType);
              if (current.some((type) => !dto.propertyTypes!.includes(type)))
                throw new BadRequestException(
                  'No se pueden retirar relaciones históricas con tipos en esta etapa',
                );
              for (const propertyType of dto.propertyTypes)
                await tx.propertySubtypeType.upsert({
                  where: {
                    subtypeId_propertyType: { subtypeId: id, propertyType },
                  },
                  create: { subtypeId: id, propertyType },
                  update: {},
                });
            }
          }
          if (level === 'groups')
            await tx.propertyFeatureGroup.update({
              where: { id },
              data: common,
            });
          if (level === 'option-sets') {
            if (dto.groupId) {
              const incompatible = await tx.propertyFeature.count({
                where: { optionSetId: id, groupId: { not: dto.groupId } },
              });
              if (incompatible)
                throw new ConflictException(
                  'El conjunto contiene características de otro grupo',
                );
            }
            await tx.propertyFeatureOptionSet.update({
              where: { id },
              data: {
                name: dto.name?.trim(),
                groupId: dto.groupId ?? undefined,
                isActive: dto.isActive,
              },
            });
          }
          if (level === 'features') {
            const groupId =
              dto.groupId === undefined
                ? (before as { groupId: string | null }).groupId
                : dto.groupId;
            const optionSetId =
              dto.optionSetId === undefined
                ? (before as { optionSetId: string | null }).optionSetId
                : dto.optionSetId;
            if (optionSetId) {
              const set = await tx.propertyFeatureOptionSet.findUnique({
                where: { id: optionSetId },
              });
              if (!set || set.groupId !== groupId)
                throw new BadRequestException(
                  'El conjunto debe pertenecer al grupo',
                );
            }
            await tx.propertyFeature.update({
              where: { id },
              data: {
                ...common,
                isFilterable: dto.isFilterable,
                groupId,
                optionSetId,
              },
            });
            await this.updateFeatureRelations(tx, id, dto);
          }
          const after = await this.repo.get(level, id, tx);
          await this.audit(tx, level, id, 'UPDATE', actorUserId, before, after);
          return after;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      this.translate(error);
    }
  }

  private translate(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2002', 'P2003', 'P2014', 'P2034'].includes(error.code)
    )
      throw new ConflictException(
        'El catálogo cambió o existe una referencia incompatible; revisá el impacto e intentá de nuevo',
      );
    throw error;
  }
}
