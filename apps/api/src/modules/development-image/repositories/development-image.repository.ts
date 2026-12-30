import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { DevelopmentImage, Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { MAX_DEVELOPMENT_IMAGES } from '../../storage/storage.constants';

export type CreateDevelopmentImageData =
  Prisma.DevelopmentImageUncheckedCreateInput;

export type UpdateDevelopmentImageData =
  Prisma.DevelopmentImageUncheckedUpdateInput;

export interface FindManyDevelopmentImagesOptions {
  developmentId?: string;
}

@Injectable()
export class DevelopmentImageRepository {
  constructor(private readonly prisma: PrismaService) {}

  private withParent<T>(
    tenantId: string,
    developmentId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        const roots = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Development" WHERE id=${developmentId} AND "tenantId"=${tenantId} FOR UPDATE`;
        if (!roots.length)
          throw new BadRequestException(
            'Emprendimiento no disponible para este tenant.',
          );
        return work(tx);
      },
      { timeout: 15000 },
    );
  }

  createWithCoverHandling(
    data: CreateDevelopmentImageData,
    demoteOthers: boolean,
  ): Promise<DevelopmentImage> {
    return this.withParent(data.tenantId, data.developmentId, async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${data.storageKey}, 0))`;
      const foreignDevelopment = await tx.developmentImage.findFirst({
        where: {
          storageKey: data.storageKey,
          NOT: { tenantId: data.tenantId, developmentId: data.developmentId },
        },
      });
      const foreignProperty = await tx.propertyImage.findFirst({
        where: { storageKey: data.storageKey },
      });
      if (foreignDevelopment || foreignProperty)
        throw new ConflictException('La clave ya pertenece a otra galería.');
      const existing = await tx.developmentImage.findFirst({
        where: {
          tenantId: data.tenantId,
          developmentId: data.developmentId,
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
      const images = await tx.developmentImage.findMany({
        where: { tenantId: data.tenantId, developmentId: data.developmentId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      });
      if (images.length >= MAX_DEVELOPMENT_IMAGES)
        throw new ConflictException('Se alcanzó el límite de imágenes.');
      for (const [index, image] of images.entries()) {
        await tx.developmentImage.update({
          where: { id: image.id },
          data: {
            sortOrder: index + (demoteOthers ? 1 : 0),
            isCover: !demoteOthers && index === 0,
          },
        });
      }
      const created = await tx.developmentImage.create({
        data: {
          ...data,
          sortOrder: demoteOthers ? 0 : images.length,
          isCover: images.length === 0 || demoteOthers,
        },
      });
      return created;
    });
  }

  findById(id: string, tenantId: string): Promise<DevelopmentImage | null> {
    return this.prisma.developmentImage.findFirst({
      where: { id, tenantId },
    });
  }

  findMany(
    tenantId: string,
    options: FindManyDevelopmentImagesOptions = {},
  ): Promise<DevelopmentImage[]> {
    const { developmentId } = options;

    return this.prisma.developmentImage.findMany({
      where: {
        tenantId,
        ...(developmentId !== undefined ? { developmentId } : {}),
      },
      orderBy: [
        { isCover: 'desc' },
        { sortOrder: 'asc' },
        { createdAt: 'asc' },
      ],
    });
  }

  countByDevelopment(developmentId: string, tenantId: string): Promise<number> {
    return this.prisma.developmentImage.count({
      where: { developmentId, tenantId },
    });
  }

  hasCoverImage(developmentId: string, tenantId: string): Promise<boolean> {
    return this.prisma.developmentImage
      .count({
        where: { developmentId, tenantId, isCover: true },
      })
      .then((count) => count > 0);
  }

  async getStatsByDevelopmentIds(
    tenantId: string,
    developmentIds: string[],
  ): Promise<Map<string, { imageCount: number; hasCoverImage: boolean }>> {
    const stats = new Map<
      string,
      { imageCount: number; hasCoverImage: boolean }
    >();

    for (const developmentId of developmentIds) {
      stats.set(developmentId, { imageCount: 0, hasCoverImage: false });
    }

    if (developmentIds.length === 0) {
      return stats;
    }

    const images = await this.prisma.developmentImage.findMany({
      where: { tenantId, developmentId: { in: developmentIds } },
      select: { developmentId: true, isCover: true },
    });

    for (const image of images) {
      const entry = stats.get(image.developmentId);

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
    data: UpdateDevelopmentImageData,
  ): Promise<DevelopmentImage | null> {
    const result = await this.prisma.developmentImage.updateMany({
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
    developmentId: string,
    data: UpdateDevelopmentImageData,
    demoteOthers: boolean,
  ): Promise<DevelopmentImage | null> {
    if (!demoteOthers) {
      return this.update(id, tenantId, data);
    }

    return this.withParent(tenantId, developmentId, async (tx) => {
      const images = await tx.developmentImage.findMany({
        where: { tenantId, developmentId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      });
      const target = images.find((image) => image.id === id);
      if (!target) return null;
      const ordered = [target, ...images.filter((image) => image.id !== id)];
      for (const [index, image] of ordered.entries()) {
        await tx.developmentImage.update({
          where: { id: image.id },
          data: {
            sortOrder: index,
            isCover: index === 0,
            ...(image.id === id ? data : {}),
          },
        });
      }
      return tx.developmentImage.findFirst({ where: { id, tenantId } });
    });
  }

  async deleteWithPromotion(
    id: string,
    tenantId: string,
    developmentId: string,
    wasCover: boolean,
  ): Promise<boolean> {
    void wasCover;
    const removed = await this.deleteManyWithPromotion(
      [id],
      tenantId,
      developmentId,
    );
    return removed.length === 1;
  }

  deleteManyWithPromotion(
    ids: string[],
    tenantId: string,
    developmentId: string,
  ): Promise<DevelopmentImage[]> {
    return this.withParent(tenantId, developmentId, async (tx) => {
      const existing = await tx.developmentImage.findMany({
        where: { tenantId, developmentId },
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
      await tx.developmentImage.deleteMany({
        where: { tenantId, developmentId, id: { in: ids } },
      });
      for (const [index, image] of existing
        .filter((item) => !requested.has(item.id))
        .entries()) {
        await tx.developmentImage.update({
          where: { id: image.id },
          data: { sortOrder: index, isCover: index === 0 },
        });
      }
      return deleted;
    });
  }

  async reorderMany(
    tenantId: string,
    developmentId: string,
    items: Array<{ id: string; sortOrder: number }>,
  ): Promise<DevelopmentImage[]> {
    return this.withParent(tenantId, developmentId, async (tx) => {
      const existing = await tx.developmentImage.findMany({
        where: { tenantId, developmentId },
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
        await tx.developmentImage.update({
          where: { id: item.id },
          data: { sortOrder: index, isCover: index === 0 },
        });
      }
      return tx.developmentImage.findMany({
        where: { tenantId, developmentId },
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
