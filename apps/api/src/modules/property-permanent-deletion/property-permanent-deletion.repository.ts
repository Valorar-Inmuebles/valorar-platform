import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const actorSelect = {
  id: true,
  tenantId: true,
  role: true,
  isActive: true,
} as const;
const tenantSelect = {
  id: true,
  status: true,
  settings: {
    select: {
      propertyPermanentDeleteEnabled: true,
      propertyPermanentDeleteVersion: true,
    },
  },
} as const;

export type DeletionActor = Prisma.UserGetPayload<{
  select: typeof actorSelect;
}>;

@Injectable()
export class PropertyPermanentDeletionRepository {
  constructor(private readonly prisma: PrismaService) {}

  readContext(
    tenantId: string,
    actorId: string,
    propertyId?: string,
    transaction?: Prisma.TransactionClient,
  ) {
    const read = async (tx: Prisma.TransactionClient) => {
      const actor = await tx.user.findUnique({
        where: { id: actorId },
        select: actorSelect,
      });
      const tenant = await tx.tenant.findUnique({
        where: { id: tenantId },
        select: tenantSelect,
      });
      // Do not read business dependencies for an unauthorized identity.
      const canInspect =
        actor?.isActive === true &&
        actor.role === 'TENANT_ADMIN' &&
        actor.tenantId === tenantId &&
        tenant?.status === 'ACTIVE';
      const property =
        propertyId && canInspect
          ? await tx.property.findFirst({
              where: { id: propertyId, tenantId },
              select: {
                id: true,
                tenantId: true,
                isActive: true,
                // Deliberately no child tenant filter: even an inconsistent FK blocks.
                // Return existence only; never expose another tenant's contract.
                rentalContracts: { select: { id: true }, take: 1 },
              },
            })
          : null;
      return { actor, tenant, property };
    };
    return transaction
      ? read(transaction)
      : this.prisma.$transaction(read, {
          isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        });
  }

  configure(
    tenantId: string,
    actorId: string,
    enabled: boolean,
    expectedVersion: number,
    authorize: (actor: DeletionActor | null) => void,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // Shared protocol: Tenant -> User -> settings. No network work in transaction.
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${tenantId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${actorId} FOR SHARE`;
      const actor = await tx.user.findUnique({
        where: { id: actorId },
        select: actorSelect,
      });
      authorize(actor);
      const tenant = await tx.tenant.findUnique({
        where: { id: tenantId },
        select: tenantSelect,
      });
      if (!tenant) return { kind: 'missing' } as const;
      const previousEnabled =
        tenant.settings?.propertyPermanentDeleteEnabled ?? false;
      const version = tenant.settings?.propertyPermanentDeleteVersion ?? 0;
      if (version !== expectedVersion) return { kind: 'conflict' } as const;
      if (previousEnabled === enabled)
        return { kind: 'ok', enabled, version } as const;

      const nextVersion = version + 1;
      await tx.tenantSetting.upsert({
        where: { tenantId },
        create: {
          tenantId,
          propertyPermanentDeleteEnabled: enabled,
          propertyPermanentDeleteVersion: nextVersion,
        },
        update: {
          propertyPermanentDeleteEnabled: enabled,
          propertyPermanentDeleteVersion: nextVersion,
        },
      });
      await tx.propertyDeletionCapabilityEvent.create({
        data: {
          tenantId,
          actorUserId: actorId,
          previousEnabled,
          enabled,
          version: nextVersion,
        },
      });
      return { kind: 'ok', enabled, version: nextVersion } as const;
    });
  }
}
