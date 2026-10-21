import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  Prisma,
  PropertyDeletionWebTask,
} from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { webDigest, WebErrorCode } from './property-web.protocol';

@Injectable()
export class PropertyWebRepository {
  constructor(private readonly prisma: PrismaService) {}
  find(id: string) {
    return this.prisma.propertyDeletionWebTask.findUnique({
      where: { id },
      include: { site: true },
    });
  }
  claim(tenantId?: string, operationId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`SELECT t.id FROM "PropertyDeletionWebTask" t JOIN "PropertyDeletionOperation" o ON o.id=t."operationId"
        WHERE o."dbDeletedAt" IS NOT NULL AND o.state<>'COMPLETED' AND NOT EXISTS (SELECT 1 FROM "Property" p WHERE p.id=t."propertyId")
          AND (${tenantId ?? null}::text IS NULL OR t."tenantId"=${tenantId ?? null})
          AND (${operationId ?? null}::text IS NULL OR t."operationId"=${operationId ?? null})
          AND ((t.state IN ('PENDING','RETRY') AND t."nextAttemptAt"<=now()) OR (t.state='LEASED' AND t."leaseUntil"<=now()))
        ORDER BY t."nextAttemptAt",t.id LIMIT 1 FOR UPDATE OF t SKIP LOCKED`;
      if (!rows.length) return null;
      return tx.propertyDeletionWebTask.update({
        where: { id: rows[0].id },
        data: {
          state: 'LEASED',
          leaseToken: randomUUID(),
          leaseUntil: new Date(Date.now() + 120000),
          attempts: { increment: 1 },
          errorCode: null,
        },
        include: { site: true },
      });
    });
  }
  async authority(task: PropertyDeletionWebTask) {
    return this.prisma.$transaction(
      async (tx) => {
        const op = await tx.propertyDeletionOperation.findUnique({
          where: {
            tenantId_id: { tenantId: task.tenantId, id: task.operationId },
          },
        });
        const roots = await tx.property.count({
          where: { id: task.propertyId },
        });
        const aliases = await tx.propertyIdentityReservation.findMany({
          where: {
            tenantId: task.tenantId,
            operationId: task.operationId,
            logicalPropertyId: task.propertyId,
            kind: 'SLUG',
            state: 'RETIRED',
          },
          select: { identityValue: true },
          orderBy: { identityValue: 'asc' },
        });
        return (
          !!op?.dbDeletedAt &&
          op.propertyId === task.propertyId &&
          op.webPublicationRevision === task.revision &&
          op.webSiteIds.includes(task.siteId) &&
          roots === 0 &&
          webDigest(task.payload) === task.payloadDigest &&
          JSON.stringify(aliases.map((a) => a.identityValue)) ===
            JSON.stringify(task.retiredSlugs)
        );
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async heartbeat(task: PropertyDeletionWebTask) {
    const result = await this.prisma.propertyDeletionWebTask.updateMany({
      where: {
        id: task.id,
        state: 'LEASED',
        leaseToken: task.leaseToken,
        leaseUntil: { gt: new Date() },
      },
      data: { leaseUntil: new Date(Date.now() + 120000) },
    });
    return result.count === 1;
  }
  async retry(task: PropertyDeletionWebTask, errorCode: WebErrorCode) {
    const delay =
      Math.min(3600000, 5000 * 2 ** Math.min(task.attempts - 1, 10)) *
      (0.8 + Math.random() * 0.2);
    return this.prisma.propertyDeletionWebTask.updateMany({
      where: { id: task.id, state: 'LEASED', leaseToken: task.leaseToken },
      data: {
        state: 'RETRY',
        errorCode,
        leaseToken: null,
        leaseUntil: null,
        nextAttemptAt: new Date(Date.now() + delay),
      },
    });
  }
  finish(
    task: PropertyDeletionWebTask,
    ack: Prisma.InputJsonValue,
    evidence: Prisma.InputJsonValue,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PropertyDeletionOperation" WHERE id=${task.operationId} AND "tenantId"=${task.tenantId} FOR UPDATE`;
      const result = await tx.propertyDeletionWebTask.updateMany({
        where: {
          id: task.id,
          state: 'LEASED',
          leaseToken: task.leaseToken,
          leaseUntil: { gt: new Date() },
        },
        data: {
          state: 'VERIFIED',
          ack,
          evidence,
          verifiedAt: new Date(),
          leaseToken: null,
          leaseUntil: null,
          errorCode: null,
        },
      });
      if (!result.count) return false;
      if (
        !(await tx.propertyDeletionWebTask.count({
          where: { operationId: task.operationId, state: { not: 'VERIFIED' } },
        }))
      )
        await tx.propertyDeletionOperation.update({
          where: {
            tenantId_id: { tenantId: task.tenantId, id: task.operationId },
          },
          data: { webState: 'SUCCEEDED' },
        });
      return true;
    });
  }
}
