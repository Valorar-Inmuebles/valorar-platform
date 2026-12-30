import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma, PropertyImage } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { MAX_PROPERTY_IMAGES } from '../../storage/storage.constants';

export type CreatePropertyImageData = Prisma.PropertyImageUncheckedCreateInput;

export type UpdatePropertyImageData = Prisma.PropertyImageUncheckedUpdateInput;

export interface FindManyPropertyImagesOptions {
  propertyId?: string;
}

@Injectable()
export class PropertyImageRepository {
  constructor(private readonly prisma: PrismaService) {}

  private withParent<T>(
    tenantId: string,
    propertyId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        const roots = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Property" WHERE id=${propertyId} AND "tenantId"=${tenantId} FOR UPDATE`;
        if (!roots.length)
          throw new BadRequestException(
            'Propiedad no disponible para este tenant.',
          );
        return work(tx);
      },
      { timeout: 15000 },
    );
  }

  createWithCoverHandling(
    data: CreatePropertyImageData,
    demoteOthers: boolean,
  ): Promise<PropertyImage> {
    return this.withParent(data.tenantId, data.propertyId, async (tx) => {
      // Serialize registrations of the same object even across different roots.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${data.storageKey}, 0))`;
      const foreignProperty = await tx.propertyImage.findFirst({
        where: {
          storageKey: data.storageKey,
          NOT: { tenantId: data.tenantId, propertyId: data.propertyId },
        },
      });
      const foreignDevelopment = await tx.developmentImage.findFirst({
        where: { storageKey: data.storageKey },
      });
      if (foreignProperty || foreignDevelopment)
        throw new ConflictException('La clave ya pertenece a otra galería.');
      const existing = await tx.propertyImage.findFirst({
        where: {
          tenantId: data.tenantId,
          propertyId: data.propertyId,
          storageKey: data.storageKey,
        },
      });
      if (existing) {
        if (
          existing.url !== (data.url ?? null) ||
          existing.altText !== (data.altText ?? null) ||
          existing.mimeType !== (data.mimeType ?? null) ||
          existing.fileSize !== (data.fileSize ?? null)
        )
          throw new ConflictException(
            'La clave ya fue registrada con otros datos.',
          );
        return existing;
      }
      const images = await tx.propertyImage.findMany({
        where: { tenantId: data.tenantId, propertyId: data.propertyId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      });
      if (images.length >= MAX_PROPERTY_IMAGES)
        throw new ConflictException('Se alcanzó el límite de imágenes.');
      for (const [index, image] of images.entries()) {
        await tx.propertyImage.update({
          where: { id: image.id },
          data: {
            sortOrder: index + (demoteOthers ? 1 : 0),
            isCover: !demoteOthers && index === 0,
          },
        });
      }
      const created = await tx.propertyImage.create({
        data: {
          ...data,
          sortOrder: demoteOthers ? 0 : images.length,
          isCover: images.length === 0 || demoteOthers,
        },
      });
      return created;
    });
  }

  findById(id: string, tenantId: string): Promise<PropertyImage | null> {
    return this.prisma.propertyImage.findFirst({
      where: { id, tenantId },
    });
  }

  findMany(
    tenantId: string,
    options: FindManyPropertyImagesOptions = {},
  ): Promise<PropertyImage[]> {
    const { propertyId } = options;

    return this.prisma.propertyImage.findMany({
      where: {
        tenantId,
        ...(propertyId !== undefined ? { propertyId } : {}),
      },
      orderBy: [
        { isCover: 'desc' },
        { sortOrder: 'asc' },
        { createdAt: 'asc' },
      ],
    });
  }

  countByProperty(propertyId: string, tenantId: string): Promise<number> {
    return this.prisma.propertyImage.count({
      where: { propertyId, tenantId },
    });
  }

  hasCoverImage(propertyId: string, tenantId: string): Promise<boolean> {
    return this.prisma.propertyImage
      .count({
        where: { propertyId, tenantId, isCover: true },
      })
      .then((count) => count > 0);
  }

  async getStatsByPropertyIds(
    tenantId: string,
    propertyIds: string[],
  ): Promise<Map<string, { imageCount: number; hasCoverImage: boolean }>> {
    const stats = new Map<
      string,
      { imageCount: number; hasCoverImage: boolean }
    >();

    for (const propertyId of propertyIds) {
      stats.set(propertyId, { imageCount: 0, hasCoverImage: false });
    }

    if (propertyIds.length === 0) {
      return stats;
    }

    const images = await this.prisma.propertyImage.findMany({
      where: { tenantId, propertyId: { in: propertyIds } },
      select: { propertyId: true, isCover: true },
    });

    for (const image of images) {
      const entry = stats.get(image.propertyId);

      if (!entry) {
        continue;
      }

      entry.imageCount += 1;

      if (image.isCover) {
        entry.hasCoverImage = true;
      }
    }

    return stats;
  }

  async update(
    id: string,
    tenantId: string,
    data: UpdatePropertyImageData,
  ): Promise<PropertyImage | null> {
    const result = await this.prisma.propertyImage.updateMany({
      where: { id, tenantId },
      data,
    });

    if (result.count === 0) {
      return null;
    }

    return this.findById(id, tenantId);
  }

  updateWithCoverHandling(
    id: string,
    tenantId: string,
    propertyId: string,
    data: UpdatePropertyImageData,
    demoteOthers: boolean,
  ): Promise<PropertyImage | null> {
    if (!demoteOthers) {
      return this.update(id, tenantId, data);
    }

    return this.withParent(tenantId, propertyId, async (tx) => {
      const images = await tx.propertyImage.findMany({
        where: { tenantId, propertyId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      });
      const target = images.find((image) => image.id === id);
      if (!target) return null;
      const ordered = [target, ...images.filter((image) => image.id !== id)];
      for (const [index, image] of ordered.entries()) {
        await tx.propertyImage.update({
          where: { id: image.id },
          data: {
            sortOrder: index,
            isCover: index === 0,
            ...(image.id === id ? data : {}),
          },
        });
      }
      return tx.propertyImage.findFirst({ where: { id, tenantId } });
    });
  }

  async deleteWithPromotion(
    id: string,
    tenantId: string,
    propertyId: string,
    wasCover: boolean,
  ): Promise<boolean> {
    void wasCover;
    const removed = await this.deleteManyWithPromotion(
      [id],
      tenantId,
      propertyId,
    );
    return removed.length === 1;
  }

  deleteManyWithPromotion(
    ids: string[],
    tenantId: string,
    propertyId: string,
  ): Promise<PropertyImage[]> {
    return this.withParent(tenantId, propertyId, async (tx) => {
      const existing = await tx.propertyImage.findMany({
        where: { tenantId, propertyId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      });
      const requested = new Set(ids);
      if (
        requested.size !== ids.length ||
        existing.filter((image) => requested.has(image.id)).length !==
          ids.length
      )
        throw new BadRequestException(
          'La selección contiene imágenes ajenas o duplicadas.',
        );
      const deleted = existing.filter((image) => requested.has(image.id));
      await tx.propertyImage.deleteMany({
        where: { tenantId, propertyId, id: { in: ids } },
      });
      for (const [index, image] of existing
        .filter((item) => !requested.has(item.id))
        .entries()) {
        await tx.propertyImage.update({
          where: { id: image.id },
          data: { sortOrder: index, isCover: index === 0 },
        });
      }
      return deleted;
    });
  }

  async reorderMany(
    tenantId: string,
    propertyId: string,
    items: Array<{ id: string; sortOrder: number }>,
  ): Promise<PropertyImage[]> {
    return this.withParent(tenantId, propertyId, async (tx) => {
      const existing = await tx.propertyImage.findMany({
        where: { tenantId, propertyId },
        select: { id: true },
      });
      const submitted = new Set(items.map((item) => item.id));
      if (
        items.length !== existing.length ||
        submitted.size !== existing.length ||
        existing.some((image) => !submitted.has(image.id))
      )
        throw new ConflictException(
          'La galería cambió; actualizá y volvé a ordenar.',
        );
      const ordered = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
      if (ordered.some((item, index) => item.sortOrder !== index))
        throw new BadRequestException(
          'El orden debe ser completo y consecutivo.',
        );
      for (const [index, item] of ordered.entries()) {
        await tx.propertyImage.update({
          where: { id: item.id },
          data: { sortOrder: index, isCover: index === 0 },
        });
      }
      return tx.propertyImage.findMany({
        where: { tenantId, propertyId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
    });
  }

  tenantExists(tenantId: string): Promise<boolean> {
    return this.prisma.tenant
      .count({ where: { id: tenantId } })
      .then((count) => count > 0);
  }
}
