import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createSearch, createSlug } from '@repo/geo-text';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  CreateGeoCatalogDto,
  UpdateGeoCatalogDto,
} from '../dto/geo-catalog-write.dto';
import { GeoCatalogLevel } from '../dto/geo-catalog-query.dto';
import { GeoRepository } from '../repositories/geo.repository';
import { GeoService } from './geo.service';

type EditableLevel = 'localities' | 'neighborhoods' | 'subneighborhoods';

@Injectable()
export class GeoCatalogWriteService {
  constructor(
    private readonly db: PrismaService,
    private readonly geo: GeoRepository,
    private readonly geoService: GeoService,
  ) {}

  private level(level: GeoCatalogLevel): EditableLevel {
    if (!['localities', 'neighborhoods', 'subneighborhoods'].includes(level))
      throw new BadRequestException(
        'Solo se pueden administrar localidades, barrios y subbarrios',
      );
    return level as EditableLevel;
  }

  async available() {
    return this.geo.hasLifecycle();
  }

  private async requireReady() {
    if (!(await this.available()))
      throw new ServiceUnavailableException(
        'Administración geográfica pendiente de migración',
      );
  }

  private async assertParent(
    level: EditableLevel,
    dto: CreateGeoCatalogDto,
    tx: Prisma.TransactionClient,
  ) {
    if (level === 'localities') {
      if (
        !dto.provinceId ||
        !dto.departmentId ||
        dto.localityId ||
        dto.neighborhoodId
      )
        throw new BadRequestException(
          'Provincia y partido/departamento son obligatorios',
        );
      const department = await tx.department.findFirst({
        where: {
          id: dto.departmentId,
          provinceId: dto.provinceId,
          isActive: true,
        },
        include: { province: true },
      });
      if (!department || department.province.countryId === null)
        throw new BadRequestException(
          'Partido/departamento incompatible o inactivo',
        );
      return { parentId: department.id, provinceId: department.provinceId };
    }
    if (level === 'neighborhoods') {
      if (
        !dto.localityId ||
        dto.departmentId ||
        dto.provinceId ||
        dto.neighborhoodId
      )
        throw new BadRequestException('Localidad / Barrio CABA obligatorio');
      const locality = await tx.locality.findFirst({
        where: {
          id: dto.localityId,
          isActive: true,
          catalogStatus: 'V2_SELECTABLE',
          department: { isActive: true },
        },
      });
      if (!locality)
        throw new BadRequestException(
          'Localidad / Barrio CABA incompatible o inactivo',
        );
      return { parentId: locality.id, provinceId: locality.provinceId };
    }
    if (
      !dto.neighborhoodId ||
      dto.localityId ||
      dto.departmentId ||
      dto.provinceId
    )
      throw new BadRequestException('Barrio / Zona obligatorio');
    const neighborhood = await tx.neighborhood.findFirst({
      where: {
        id: dto.neighborhoodId,
        isActive: true,
        locality: {
          isActive: true,
          catalogStatus: 'V2_SELECTABLE',
          department: { isActive: true },
        },
      },
    });
    if (!neighborhood)
      throw new BadRequestException('Barrio / Zona incompatible o inactivo');
    return { parentId: neighborhood.id };
  }

  private async duplicate(
    level: EditableLevel,
    parentId: string,
    name: string,
    slug: string,
    exceptId: string | undefined,
    tx: Prisma.TransactionClient,
    provinceId?: string,
  ) {
    const search = createSearch(name);
    const sameName =
      level === 'localities'
        ? await tx.locality.findFirst({
            where: {
              departmentId: parentId,
              search,
              ...(exceptId ? { id: { not: exceptId } } : {}),
            },
            select: { id: true },
          })
        : level === 'neighborhoods'
          ? await tx.neighborhood.findFirst({
              where: {
                localityId: parentId,
                search,
                ...(exceptId ? { id: { not: exceptId } } : {}),
              },
              select: { id: true },
            })
          : await tx.subNeighborhood.findFirst({
              where: {
                neighborhoodId: parentId,
                search,
                ...(exceptId ? { id: { not: exceptId } } : {}),
              },
              select: { id: true },
            });
    if (sameName)
      throw new ConflictException(
        'Nombre equivalente dentro del mismo ámbito territorial',
      );
    if (exceptId) return;
    const collision =
      level === 'localities'
        ? await tx.locality.findFirst({
            where: { provinceId, slug },
            select: { id: true },
          })
        : level === 'neighborhoods'
          ? await tx.neighborhood.findFirst({
              where: { localityId: parentId, slug },
              select: { id: true },
            })
          : await tx.subNeighborhood.findFirst({
              where: { neighborhoodId: parentId, slug },
              select: { id: true },
            });
    if (collision)
      throw new ConflictException(
        'Slug existente; desambiguar el nombre antes de guardar',
      );
  }

  private translate(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2002' || error.code === 'P2034')
    )
      throw new ConflictException(
        'El nombre o slug ya existe; actualizá la lista y volvé a intentar',
      );
    throw error;
  }

  async create(
    levelInput: GeoCatalogLevel,
    dto: CreateGeoCatalogDto,
    actorUserId: string,
  ) {
    const level = this.level(levelInput);
    await this.requireReady();
    const name = dto.name.trim();
    const slug = createSlug(name);
    if (!slug) throw new BadRequestException('Nombre inválido');
    try {
      const result = await this.db.$transaction(
        async (tx) => {
          const { parentId, provinceId } = await this.assertParent(
            level,
            dto,
            tx,
          );
          await this.duplicate(
            level,
            parentId,
            name,
            slug,
            undefined,
            tx,
            provinceId,
          );
          const fields = { name, slug, search: createSearch(name) };
          const entity =
            level === 'localities'
              ? await tx.locality.create({
                  data: {
                    ...fields,
                    provinceId: provinceId!,
                    departmentId: parentId,
                    catalogStatus: 'V2_SELECTABLE',
                    legacyVisible: false,
                    postalCode: dto.postalCode?.trim() || null,
                  },
                })
              : level === 'neighborhoods'
                ? await tx.neighborhood.create({
                    data: { ...fields, localityId: parentId },
                  })
                : await tx.subNeighborhood.create({
                    data: { ...fields, neighborhoodId: parentId },
                  });
          const external = await tx.geoExternalRecord.create({
            data: {
              source: 'VALORAR_MANUAL',
              objectType: level,
              externalId: entity.id,
              datasetVersion: 'catalog-v1',
              originalName: name,
              capturedAt: new Date(),
            },
          });
          await tx.geoCorrespondence.create({
            data: {
              externalRecordId: external.id,
              relation: 'IDENTITY',
              status: 'PENDING',
              method: 'MANUAL_CATALOG',
              evidence: { actorUserId },
              ...(level === 'localities'
                ? { localityId: entity.id }
                : level === 'neighborhoods'
                  ? { neighborhoodId: entity.id }
                  : { subNeighborhoodId: entity.id }),
            },
          });
          await tx.geoCatalogOperation.create({
            data: {
              actorUserId,
              entityType: level,
              entityId: entity.id,
              action: 'CREATE',
            },
          });
          return entity;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      this.geoService.invalidateCache();
      return result;
    } catch (error) {
      return this.translate(error);
    }
  }

  async update(
    levelInput: GeoCatalogLevel,
    id: string,
    dto: UpdateGeoCatalogDto,
    actorUserId: string,
  ) {
    const level = this.level(levelInput);
    await this.requireReady();
    if (
      dto.name === undefined &&
      dto.isActive === undefined &&
      dto.postalCode === undefined
    )
      throw new BadRequestException('Sin cambios');
    if (dto.postalCode !== undefined && level !== 'localities')
      throw new BadRequestException(
        'Código postal solo disponible para localidades',
      );
    try {
      const result = await this.db.$transaction(
        async (tx) => {
          const existing =
            level === 'localities'
              ? await tx.locality.findUnique({ where: { id } })
              : level === 'neighborhoods'
                ? await tx.neighborhood.findUnique({ where: { id } })
                : await tx.subNeighborhood.findUnique({ where: { id } });
          if (!existing)
            throw new NotFoundException('Registro geográfico inexistente');
          if (
            level === 'localities' &&
            'catalogStatus' in existing &&
            existing.catalogStatus !== 'V2_SELECTABLE'
          )
            throw new BadRequestException(
              'Las localidades históricas V1 son solo de consulta',
            );
          if (level === 'neighborhoods' || level === 'subneighborhoods') {
            const parentV2 =
              level === 'neighborhoods'
                ? await tx.locality.findFirst({
                    where: {
                      id: (existing as { localityId: string }).localityId,
                      catalogStatus: 'V2_SELECTABLE',
                    },
                    select: { id: true },
                  })
                : await tx.neighborhood.findFirst({
                    where: {
                      id: (existing as { neighborhoodId: string })
                        .neighborhoodId,
                      locality: { catalogStatus: 'V2_SELECTABLE' },
                    },
                    select: { id: true },
                  });
            if (!parentV2)
              throw new BadRequestException(
                'Los registros históricos V1 son solo de consulta',
              );
          }
          if (dto.name !== undefined) {
            const name = dto.name.trim();
            if (!createSlug(name))
              throw new BadRequestException('Nombre inválido');
            const parentId =
              level === 'localities'
                ? (existing as { departmentId: string | null }).departmentId
                : level === 'neighborhoods'
                  ? (existing as { localityId: string }).localityId
                  : (existing as { neighborhoodId: string }).neighborhoodId;
            if (!parentId)
              throw new BadRequestException('Padre acreditado requerido');
            await this.duplicate(level, parentId, name, existing.slug, id, tx);
          }
          if (dto.isActive === true) {
            const parent =
              level === 'localities'
                ? await tx.department.findFirst({
                    where: {
                      id:
                        (existing as { departmentId: string | null })
                          .departmentId ?? '',
                      isActive: true,
                    },
                  })
                : level === 'neighborhoods'
                  ? await tx.locality.findFirst({
                      where: {
                        id: (existing as { localityId: string }).localityId,
                        isActive: true,
                        catalogStatus: 'V2_SELECTABLE',
                        department: { isActive: true },
                      },
                    })
                  : await tx.neighborhood.findFirst({
                      where: {
                        id: (existing as { neighborhoodId: string })
                          .neighborhoodId,
                        isActive: true,
                        locality: {
                          isActive: true,
                          department: { isActive: true },
                        },
                      },
                    });
            if (!parent)
              throw new BadRequestException(
                'No se puede activar bajo un padre inactivo',
              );
          }
          // Parent IDs and published slugs are never accepted by the update DTO.
          const fields = {
            ...(dto.name !== undefined
              ? { name: dto.name.trim(), search: createSearch(dto.name) }
              : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          };
          const updated =
            level === 'localities'
              ? await tx.locality.update({
                  where: { id },
                  data: {
                    ...fields,
                    ...(dto.postalCode !== undefined
                      ? { postalCode: dto.postalCode?.trim() || null }
                      : {}),
                  },
                })
              : level === 'neighborhoods'
                ? await tx.neighborhood.update({ where: { id }, data: fields })
                : await tx.subNeighborhood.update({
                    where: { id },
                    data: fields,
                  });
          await tx.geoCatalogOperation.create({
            data: {
              actorUserId,
              entityType: level,
              entityId: id,
              action:
                dto.isActive !== undefined
                  ? dto.isActive
                    ? 'ACTIVATE'
                    : 'DEACTIVATE'
                  : 'UPDATE',
            },
          });
          return updated;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      this.geoService.invalidateCache();
      return result;
    } catch (error) {
      return this.translate(error);
    }
  }
}
