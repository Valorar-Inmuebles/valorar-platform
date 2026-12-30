import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

export type PropertyFeatureAssignmentWithFeature =
  Prisma.PropertyFeatureAssignmentGetPayload<{
    include: { feature: true };
  }>;

export type ReplacePropertyFeatureAssignmentItem = {
  featureId: string;
  value?: string | null;
};

@Injectable()
export class PropertyFeatureAssignmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  findManyByProperty(
    propertyId: string,
    tenantId: string,
  ): Promise<PropertyFeatureAssignmentWithFeature[]> {
    return this.prisma.propertyFeatureAssignment.findMany({
      where: { propertyId, tenantId },
      include: { feature: true },
      orderBy: [
        { feature: { category: 'asc' } },
        { feature: { sortOrder: 'asc' } },
        { feature: { name: 'asc' } },
      ],
    });
  }

  findByPropertyAndFeature(
    propertyId: string,
    featureId: string,
    tenantId: string,
  ): Promise<PropertyFeatureAssignmentWithFeature | null> {
    return this.prisma.propertyFeatureAssignment.findFirst({
      where: { propertyId, featureId, tenantId },
      include: { feature: true },
    });
  }

  create(
    propertyId: string,
    tenantId: string,
    featureId: string,
    value?: string | null,
  ): Promise<PropertyFeatureAssignmentWithFeature> {
    return this.prisma.propertyFeatureAssignment.create({
      data: {
        tenantId,
        propertyId,
        featureId,
        value: value ?? null,
      },
      include: { feature: true },
    });
  }

  async deleteByPropertyAndFeature(
    propertyId: string,
    featureId: string,
    tenantId: string,
  ): Promise<PropertyFeatureAssignmentWithFeature | null> {
    const existing = await this.findByPropertyAndFeature(
      propertyId,
      featureId,
      tenantId,
    );

    if (!existing) {
      return null;
    }

    await this.prisma.propertyFeatureAssignment.deleteMany({
      where: { propertyId, featureId, tenantId },
    });

    return existing;
  }

  replaceAll(
    propertyId: string,
    tenantId: string,
    items: ReplacePropertyFeatureAssignmentItem[],
    append = false,
  ): Promise<PropertyFeatureAssignmentWithFeature[]> {
    return this.prisma.$transaction(async (tx) => {
      // Serialize all assignment writes for this tenant/property, including
      // concurrent attempts to pick two options from the same SINGLE set.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "Property" WHERE id = ${propertyId} AND "tenantId" = ${tenantId} FOR UPDATE`;
      if (!locked.length)
        throw new NotFoundException('Propiedad no encontrada');
      const previous = await tx.propertyFeatureAssignment.findMany({
        where: { propertyId, tenantId },
      });
      if (
        append &&
        previous.some((row) => row.featureId === items[0]?.featureId)
      )
        throw new ConflictException('La característica ya está asignada');
      const desired = append
        ? [
            ...previous.map((row) => ({
              featureId: row.featureId,
              value: row.value,
            })),
            ...items,
          ]
        : items;
      const previousIds = new Set(previous.map((row) => row.featureId));
      const ids = desired.map((item) => item.featureId);
      if (new Set(ids).size !== ids.length)
        throw new BadRequestException('Características duplicadas');
      const property = await tx.property.findFirst({
        where: { id: propertyId, tenantId },
        select: { propertyType: true },
      });
      const features = await tx.propertyFeature.findMany({
        where: { id: { in: ids } },
        include: { group: true, optionSet: true, applicability: true },
      });
      if (features.length !== ids.length)
        throw new BadRequestException('Característica inexistente');
      for (const feature of features) {
        if (previousIds.has(feature.id)) continue; // Retain historical selections unchanged.
        if (
          !feature.isActive ||
          (feature.group && !feature.group.isActive) ||
          (feature.optionSet && !feature.optionSet.isActive)
        )
          throw new BadRequestException(
            'La característica no está disponible para nuevas selecciones',
          );
        if (
          feature.ruleState === 'ENFORCED' &&
          !feature.applicability.some(
            (row) =>
              row.isActive &&
              row.context === 'PROPERTY' &&
              row.propertyType === property?.propertyType,
          )
        )
          throw new BadRequestException(
            'La característica no es aplicable a este tipo de inmueble',
          );
        if (
          feature.optionSet?.selectionMode === 'SINGLE' &&
          features.some(
            (other) =>
              other.id !== feature.id &&
              other.optionSetId === feature.optionSetId,
          )
        )
          throw new BadRequestException(
            'Seleccioná una sola característica de este conjunto',
          );
      }
      await tx.propertyFeatureAssignment.deleteMany({
        where: { propertyId, tenantId, featureId: { notIn: ids } },
      });
      const added = desired.filter((item) => !previousIds.has(item.featureId));
      if (added.length)
        await tx.propertyFeatureAssignment.createMany({
          data: added.map((item) => ({
            tenantId,
            propertyId,
            featureId: item.featureId,
            value: item.value ?? null,
          })),
        });
      for (const item of desired) {
        const old = previous.find((row) => row.featureId === item.featureId);
        if (old && item.value !== undefined && item.value !== old.value)
          await tx.propertyFeatureAssignment.update({
            where: { id: old.id },
            data: { value: item.value },
          });
      }

      return tx.propertyFeatureAssignment.findMany({
        where: { propertyId, tenantId },
        include: { feature: true },
        orderBy: [
          { feature: { category: 'asc' } },
          { feature: { sortOrder: 'asc' } },
          { feature: { name: 'asc' } },
        ],
      });
    });
  }

  async countByPropertyIds(
    tenantId: string,
    propertyIds: string[],
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();

    for (const propertyId of propertyIds) {
      counts.set(propertyId, 0);
    }

    if (propertyIds.length === 0) {
      return counts;
    }

    const rows = await this.prisma.propertyFeatureAssignment.groupBy({
      by: ['propertyId'],
      where: {
        tenantId,
        propertyId: { in: propertyIds },
      },
      _count: { _all: true },
    });

    for (const row of rows) {
      counts.set(row.propertyId, row._count._all);
    }

    return counts;
  }
}
