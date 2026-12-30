import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { validateDevelopmentCatalogSelection } from '../../development/validation/catalog-assignment';

export type DevelopmentTypologyFeatureAssignmentWithFeature =
  Prisma.DevelopmentTypologyFeatureAssignmentGetPayload<{
    include: { feature: true };
  }>;

export type ReplaceDevelopmentTypologyFeatureAssignmentItem = {
  featureId: string;
  value?: string | null;
};

@Injectable()
export class DevelopmentTypologyFeatureAssignmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  findManyByTypology(
    typologyId: string,
    tenantId: string,
  ): Promise<DevelopmentTypologyFeatureAssignmentWithFeature[]> {
    return this.prisma.developmentTypologyFeatureAssignment.findMany({
      where: { typologyId, tenantId },
      include: { feature: true },
      orderBy: [
        { feature: { category: 'asc' } },
        { feature: { sortOrder: 'asc' } },
        { feature: { name: 'asc' } },
      ],
    });
  }

  findByTypologyAndFeature(
    typologyId: string,
    featureId: string,
    tenantId: string,
  ): Promise<DevelopmentTypologyFeatureAssignmentWithFeature | null> {
    return this.prisma.developmentTypologyFeatureAssignment.findFirst({
      where: { typologyId, featureId, tenantId },
      include: { feature: true },
    });
  }

  create(
    typologyId: string,
    tenantId: string,
    featureId: string,
    value?: string | null,
  ): Promise<DevelopmentTypologyFeatureAssignmentWithFeature> {
    return this.prisma.developmentTypologyFeatureAssignment.create({
      data: {
        tenantId,
        typologyId,
        featureId,
        value: value ?? null,
      },
      include: { feature: true },
    });
  }

  async deleteByTypologyAndFeature(
    typologyId: string,
    featureId: string,
    tenantId: string,
  ): Promise<DevelopmentTypologyFeatureAssignmentWithFeature | null> {
    const existing = await this.findByTypologyAndFeature(
      typologyId,
      featureId,
      tenantId,
    );

    if (!existing) {
      return null;
    }

    await this.prisma.developmentTypologyFeatureAssignment.deleteMany({
      where: { typologyId, featureId, tenantId },
    });

    return existing;
  }

  replaceAll(
    typologyId: string,
    tenantId: string,
    items: ReplaceDevelopmentTypologyFeatureAssignmentItem[],
    append = false,
  ): Promise<DevelopmentTypologyFeatureAssignmentWithFeature[]> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "DevelopmentTypology" WHERE id = ${typologyId} AND "tenantId" = ${tenantId} FOR UPDATE`;
      if (!locked.length)
        throw new NotFoundException('Tipología no encontrada');
      const previous = await tx.developmentTypologyFeatureAssignment.findMany({
        where: { typologyId, tenantId },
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
      validateDevelopmentCatalogSelection(
        features,
        previousIds,
        'DEVELOPMENT_TYPOLOGY',
      );
      await tx.developmentTypologyFeatureAssignment.deleteMany({
        where: { typologyId, tenantId, featureId: { notIn: ids } },
      });
      const added = desired.filter((item) => !previousIds.has(item.featureId));
      if (added.length)
        await tx.developmentTypologyFeatureAssignment.createMany({
          data: added.map((item) => ({
            tenantId,
            typologyId,
            featureId: item.featureId,
            value: item.value ?? null,
          })),
        });
      for (const item of desired) {
        const old = previous.find((row) => row.featureId === item.featureId);
        if (old && item.value !== undefined && item.value !== old.value)
          await tx.developmentTypologyFeatureAssignment.update({
            where: { id: old.id },
            data: { value: item.value },
          });
      }

      return tx.developmentTypologyFeatureAssignment.findMany({
        where: { typologyId, tenantId },
        include: { feature: true },
        orderBy: [
          { feature: { category: 'asc' } },
          { feature: { sortOrder: 'asc' } },
          { feature: { name: 'asc' } },
        ],
      });
    });
  }
}
