import { randomUUID } from 'node:crypto';
import type {
  Prisma,
  PropertyDeletionOperation,
} from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { recoverySnapshot } from './property-recovery.validation';
import { RecoveryError, RecoveryErrorCode } from './property-recovery.protocol';

export class PropertyRecoveryRepository {
  constructor(private readonly prisma: PrismaService) {}
  claim(tenantId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "PropertyDeletionOperation" WHERE id=${id} AND "tenantId"=${tenantId} AND "dbDeletedAt" IS NOT NULL AND state<>'COMPLETED' AND ("nextAttemptAt" IS NULL OR "nextAttemptAt"<=now()) AND ("recoveryLeaseUntil" IS NULL OR "recoveryLeaseUntil"<=now()) FOR UPDATE SKIP LOCKED`;
      if (!rows.length) return null;
      return tx.propertyDeletionOperation.update({
        where: { tenantId_id: { tenantId, id } },
        data: {
          recoveryLeaseToken: randomUUID(),
          recoveryLeaseUntil: new Date(Date.now() + 120000),
          attemptCount: { increment: 1 },
          recoveryError: null,
          state: 'STORAGE_PENDING',
        },
      });
    });
  }
  snapshot(operation: PropertyDeletionOperation) {
    return this.prisma.$transaction((tx) => recoverySnapshot(tx, operation), {
      isolationLevel: 'RepeatableRead',
      timeout: 15000,
    });
  }
  async heartbeat(op: PropertyDeletionOperation) {
    const result = await this.prisma.propertyDeletionOperation.updateMany({
      where: {
        id: op.id,
        tenantId: op.tenantId,
        recoveryLeaseToken: op.recoveryLeaseToken,
        recoveryLeaseUntil: { gt: new Date() },
        state: { not: 'COMPLETED' },
      },
      data: { recoveryLeaseUntil: new Date(Date.now() + 120000) },
    });
    if (!result.count) throw new RecoveryError('LEASE_LOST');
  }
  private async locked(
    tx: Prisma.TransactionClient,
    op: PropertyDeletionOperation,
  ) {
    const rows = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM "PropertyDeletionOperation" WHERE id=${op.id} AND "tenantId"=${op.tenantId} AND "recoveryLeaseToken"=${op.recoveryLeaseToken} AND "recoveryLeaseUntil">now() AND state<>'COMPLETED' FOR UPDATE`;
    if (!rows.length) throw new RecoveryError('LEASE_LOST');
  }
  record(
    op: PropertyDeletionOperation,
    resourceId: string,
    evidence: Prisma.InputJsonValue,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.locked(tx, op);
      const result = await tx.propertyDeletionResource.updateMany({
        where: {
          id: resourceId,
          tenantId: op.tenantId,
          operationId: op.id,
          cleanupState: { not: 'SUCCEEDED' },
        },
        data: {
          cleanupState: 'SUCCEEDED',
          cleanupEvidence: evidence,
          errorCode: null,
        },
      });
      if (result.count)
        await tx.propertyDeletionEvent.create({
          data: {
            tenantId: op.tenantId,
            operationId: op.id,
            actorUserId: 'system:property-deletion-recovery',
            type: 'CLEANUP_PROGRESS',
          },
        });
    });
  }
  startResource(op: PropertyDeletionOperation, resourceId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.locked(tx, op);
      await tx.propertyDeletionResource.updateMany({
        where: {
          id: resourceId,
          tenantId: op.tenantId,
          operationId: op.id,
          cleanupState: { not: 'SUCCEEDED' },
        },
        data: {
          cleanupState: 'PENDING',
          attemptCount: { increment: 1 },
          errorCode: null,
        },
      });
    });
  }
  storageDone(op: PropertyDeletionOperation) {
    return this.prisma.$transaction(async (tx) => {
      await this.locked(tx, op);
      if (
        await tx.propertyDeletionResource.count({
          where: {
            operationId: op.id,
            tenantId: op.tenantId,
            cleanupState: { not: 'SUCCEEDED' },
          },
        })
      )
        throw new RecoveryError('CONTEXT');
      await tx.propertyDeletionOperation.update({
        where: { id: op.id },
        data: { storageState: 'SUCCEEDED' },
      });
    });
  }
  finish(op: PropertyDeletionOperation) {
    return this.prisma.$transaction(
      async (tx) => {
        await this.locked(tx, op);
        const current = await tx.propertyDeletionOperation.findUniqueOrThrow({
          where: { tenantId_id: { tenantId: op.tenantId, id: op.id } },
        });
        const snapshot = await recoverySnapshot(tx, current);
        if (
          current.storageState !== 'SUCCEEDED' ||
          snapshot.resources.some(
            (r) => r.cleanupState !== 'SUCCEEDED' || !r.cleanupEvidence,
          )
        )
          throw new RecoveryError('CONTEXT');
        if (
          current.webState !== 'SUCCEEDED' ||
          snapshot.tasks.some(
            (t) => t.state !== 'VERIFIED' || !t.evidence || !t.ack,
          )
        )
          throw new RecoveryError('WEB_PENDING');
        await tx.propertyDeletionOperation.update({
          where: { id: op.id },
          data: {
            state: 'COMPLETED',
            completedAt: new Date(),
            recoveryLeaseToken: null,
            recoveryLeaseUntil: null,
            recoveryError: null,
            nextAttemptAt: null,
            version: { increment: 1 },
          },
        });
        await tx.propertyDeletionEvent.create({
          data: {
            tenantId: op.tenantId,
            operationId: op.id,
            actorUserId: 'system:property-deletion-recovery',
            type: 'COMPLETED',
          },
        });
      },
      { timeout: 15000 },
    );
  }
  fail(op: PropertyDeletionOperation, code: RecoveryErrorCode) {
    const delay = Math.min(3600000, 5000 * 2 ** Math.min(op.attemptCount, 10));
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.propertyDeletionOperation.updateMany({
        where: {
          id: op.id,
          tenantId: op.tenantId,
          recoveryLeaseToken: op.recoveryLeaseToken,
          recoveryLeaseUntil: { gt: new Date() },
          state: { not: 'COMPLETED' },
        },
        data: {
          state: code === 'WEB_PENDING' ? 'STORAGE_PENDING' : 'FAILED',
          recoveryError: code,
          nextAttemptAt: new Date(Date.now() + delay),
          recoveryLeaseToken: null,
          recoveryLeaseUntil: null,
        },
      });
      if (result.count) {
        await tx.propertyDeletionResource.updateMany({
          where: {
            tenantId: op.tenantId,
            operationId: op.id,
            cleanupState: 'PENDING',
          },
          data: { cleanupState: 'FAILED', errorCode: 'TRANSACTION_FAILED' },
        });
        await tx.propertyDeletionEvent.create({
          data: {
            tenantId: op.tenantId,
            operationId: op.id,
            actorUserId: 'system:property-deletion-recovery',
            type: code === 'WEB_PENDING' ? 'CLEANUP_PROGRESS' : 'FAILED',
          },
        });
      }
      return result;
    });
  }
}
