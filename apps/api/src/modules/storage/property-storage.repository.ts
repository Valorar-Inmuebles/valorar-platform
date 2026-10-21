import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MAX_PROPERTY_IMAGES } from './storage.constants';

@Injectable()
export class PropertyStorageRepository {
  constructor(private readonly prisma: PrismaService) {}

  withRoot<T>(
    tenantId: string,
    propertyId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const roots = await tx.$queryRaw<
          { isActive: boolean; pendingDeletionOperationId: string | null }[]
        >`
        SELECT "isActive","pendingDeletionOperationId" FROM "Property"
        WHERE id=${propertyId} AND "tenantId"=${tenantId} FOR UPDATE`;
        if (!roots.length) throw new NotFoundException();
        if (!roots[0].isActive || roots[0].pendingDeletionOperationId)
          throw new ConflictException('La propiedad no admite uploads.');
        return work(tx);
      },
      { timeout: 15000 },
    );
  }

  async issue(data: Prisma.StorageUploadIntentUncheckedCreateInput) {
    return this.withRoot(data.tenantId, data.propertyId, async (tx) => {
      const existing = await tx.storageUploadIntent.findUnique({
        where: {
          tenantId_requestKeyHash: {
            tenantId: data.tenantId,
            requestKeyHash: data.requestKeyHash,
          },
        },
      });
      if (existing) {
        if (
          existing.requestHash !== data.requestHash ||
          existing.propertyId !== data.propertyId
        )
          throw new ConflictException(
            'La operación de upload tiene otro contenido.',
          );
        return existing;
      }
      const count = await tx.propertyImage.count({
        where: { tenantId: data.tenantId, propertyId: data.propertyId },
      });
      const pending = await tx.storageUploadIntent.count({
        where: {
          tenantId: data.tenantId,
          propertyId: data.propertyId,
          origin: 'CONTROLLED_UPLOAD',
          state: { not: 'SETTLED' },
        },
      });
      if (count + pending >= MAX_PROPERTY_IMAGES)
        throw new ConflictException(
          'Se alcanzó el límite de imágenes o uploads pendientes.',
        );
      return tx.storageUploadIntent.create({ data });
    });
  }

  async claim(tenantId: string, propertyId: string, id: string) {
    return this.withRoot(tenantId, propertyId, async (tx) => {
      const result = await tx.storageUploadIntent.updateMany({
        where: {
          id,
          tenantId,
          propertyId,
          state: 'ISSUED',
          origin: 'CONTROLLED_UPLOAD',
        },
        data: { state: 'UPLOADING' },
      });
      if (result.count !== 1)
        throw new ConflictException(
          'Upload pendiente de finalización; no se repite el PUT.',
        );
    });
  }

  async settle(
    tenantId: string,
    propertyId: string,
    id: string,
    receipt: { receiptDigest: string; generation: string },
  ) {
    return this.withRoot(tenantId, propertyId, async (tx) => {
      const intent = await tx.storageUploadIntent.findFirstOrThrow({
        where: { id, tenantId, propertyId, state: 'UPLOADING' },
      });
      await tx.storageUploadIntent.update({
        where: { id },
        data: { state: 'SETTLED', ...receipt, settledAt: new Date() },
      });
      const count = await tx.propertyImage.count({
        where: { tenantId, propertyId },
      });
      if (count >= MAX_PROPERTY_IMAGES)
        throw new ConflictException('Se alcanzó el límite de imágenes.');
      return tx.propertyImage.create({
        data: {
          id,
          tenantId,
          propertyId,
          storageKey: intent.storageKey,
          url: intent.publicUrl,
          mimeType: intent.mimeType,
          fileSize: intent.fileSize,
          sortOrder: count,
          isCover: count === 0,
        },
      });
    });
  }

  async replay(tenantId: string, propertyId: string, id: string) {
    const image = await this.prisma.propertyImage.findFirst({
      where: { id, tenantId, propertyId },
    });
    if (!image)
      throw new ConflictException(
        'El upload ya finalizó; su imagen fue desvinculada.',
      );
    return image;
  }
}
