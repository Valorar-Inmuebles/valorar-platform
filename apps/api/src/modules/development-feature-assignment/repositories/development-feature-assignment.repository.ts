import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { validateDevelopmentCatalogSelection } from '../../development/validation/catalog-assignment';

export type DevelopmentFeatureAssignmentWithFeature =
  Prisma.DevelopmentFeatureAssignmentGetPayload<{
    include: { feature: true };
  }>;

export type ReplaceDevelopmentFeatureAssignmentItem = {
  featureId: string;
  value?: string | null;
};

@Injectable()
export class DevelopmentFeatureAssignmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  findManyByDevelopment(
    developmentId: string,
    tenantId: string,
  ): Promise<DevelopmentFeatureAssignmentWithFeature[]> {
    return this.prisma.developmentFeatureAssignment.findMany({
      where: { developmentId, tenantId },
      include: { feature: true },
      orderBy: [
        { feature: { category: 'asc' } },
        { feature: { sortOrder: 'asc' } },
        { feature: { name: 'asc' } },
      ],
    });
  }

  findByDevelopmentAndFeature(
    developmentId: string,
    featureId: string,
    tenantId: string,
  ): Promise<DevelopmentFeatureAssignmentWithFeature | null> {
    return this.prisma.developmentFeatureAssignment.findFirst({
      where: { developmentId, featureId, tenantId },
      include: { feature: true },
    });
  }

  create(
    developmentId: string,
    tenantId: string,
    featureId: string,
    value?: string | null,
  ): Promise<DevelopmentFeatureAssignmentWithFeature> {
    return this.prisma.developmentFeatureAssignment.create({
      data: {
        tenantId,
        developmentId,
        featureId,
        value: value ?? null,
      },
      include: { feature: true },
    });
  }

  async deleteByDevelopmentAndFeature(
    developmentId: string,
    featureId: string,
    tenantId: string,
  ): Promise<DevelopmentFeatureAssignmentWithFeature | null> {
    const existing = await this.findByDevelopmentAndFeature(
      developmentId,
      featureId,
      tenantId,
    );

    if (!existing) {
      return null;
    }

    await this.prisma.developmentFeatureAssignment.deleteMany({
      where: { developmentId, featureId, tenantId },
    });

    return existing;
  }

  replaceAll(
    developmentId: string,
    tenantId: string,
    items: ReplaceDevelopmentFeatureAssignmentItem[],
    append = false,
  ): Promise<DevelopmentFeatureAssignmentWithFeature[]> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "Development" WHERE id = ${developmentId} AND "tenantId" = ${tenantId} FOR UPDATE`;
      if (!locked.length)
        throw new NotFoundException('Emprendimiento no encontrado');
      const previous = await tx.developmentFeatureAssignment.findMany({
        where: { developmentId, tenantId },
      });
      if (
        append &&
        previous.some((row) => row.featureId === items[0]?.featureId)
      )
        throw new BadRequestException('La característica ya está asignada');
      const desired = append
        ? [
            ...previous.map((row) => ({
              featureId: row.featureId,
              value: row.value,
            })),
            ...items,
          ]
        : items;
      const ids = desired.map((item) => item.featureId);
      if (new Set(ids).size !== ids.length)
        throw new BadRequestException('Características duplicadas');
      const features = await tx.propertyFeature.findMany({
        where: { id: { in: ids } },
        include: { group: true, optionSet: true, applicability: true },
      });
      if (features.length !== ids.length)
        throw new BadRequestException('Característica inexistente');
      const previousIds = new Set(previous.map((item) => item.featureId));
      validateDevelopmentCatalogSelection(features, previousIds, 'DEVELOPMENT');
      await tx.developmentFeatureAssignment.deleteMany({
        where: { developmentId, tenantId, featureId: { notIn: ids } },
      });
      const added = desired.filter((item) => !previousIds.has(item.featureId));
      if (added.length)
        await tx.developmentFeatureAssignment.createMany({
          data: added.map((item) => ({
            tenantId,
            developmentId,
            featureId: item.featureId,
            value: item.value ?? null,
          })),
        });
      for (const item of desired) {
        const old = previous.find((row) => row.featureId === item.featureId);
        if (old && item.value !== undefined && item.value !== old.value)
          await tx.developmentFeatureAssignment.update({
            where: { id: old.id },
            data: { value: item.value },
          });
      }

      return tx.developmentFeatureAssignment.findMany({
        where: { developmentId, tenantId },
        include: { feature: true },
        orderBy: [
          { feature: { category: 'asc' } },
          { feature: { sortOrder: 'asc' } },
          { feature: { name: 'asc' } },
        ],
      });
    });
  }

  async countByDevelopmentIds(
    tenantId: string,
    developmentIds: string[],
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();

    for (const developmentId of developmentIds) {
      counts.set(developmentId, 0);
    }

    if (developmentIds.length === 0) {
      return counts;
    }

    const rows = await this.prisma.developmentFeatureAssignment.groupBy({
      by: ['developmentId'],
      where: {
        tenantId,
        developmentId: { in: developmentIds },
      },
      _count: { _all: true },
    });

    for (const row of rows) {
      counts.set(row.developmentId, row._count._all);
    }

    return counts;
  }
}
