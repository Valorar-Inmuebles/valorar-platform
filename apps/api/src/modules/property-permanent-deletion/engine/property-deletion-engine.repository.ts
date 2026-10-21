import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type {
  Prisma,
  PropertyDeletionError,
  PropertyDeletionEventType,
} from '../../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  DeletionManifest,
  PropertyDeletionBlocked,
} from './property-deletion-engine.types';
import { assertPropertyDeletionExecutionReleased } from './property-deletion-execution-gate';
import { captureStorageManifest } from '../../storage/property-storage-manifest';
import { enqueuePropertyWebTasks } from '../web/property-web.enqueue';
import { webDigest } from '../web/property-web.protocol';

export const deletionHash = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const maxRows = 1000;

@Injectable()
export class PropertyDeletionEngineRepository {
  constructor(private readonly prisma: PrismaService) {}

  withLocks<T>(
    tenantId: string,
    actorId: string,
    propertyId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id"=${tenantId} FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${actorId} FOR SHARE`;
        await tx.$queryRaw`SELECT "id" FROM "Property" WHERE "id"=${propertyId} AND "tenantId"=${tenantId} FOR UPDATE`;
        return work(tx);
      },
      { timeout: 15000, maxWait: 5000 },
    );
  }

  findOperation(tenantId: string, id: string) {
    return this.prisma.propertyDeletionOperation.findFirst({
      where: { id, tenantId },
    });
  }

  async reviewContext(
    tx: Prisma.TransactionClient,
    tenantId: string,
    propertyId: string,
  ) {
    const property = await tx.property.findFirst({
      where: { id: propertyId, tenantId },
      select: { slug: true, pendingDeletionOperationId: true },
    });
    const identities = await tx.propertyIdentityReservation.findMany({
      where: { tenantId, logicalPropertyId: propertyId },
      take: 1001,
    });
    const siteCount = await tx.propertyWebSite.count({ where: { tenantId } });
    const latestOperation = await tx.propertyDeletionOperation.findFirst({
      where: { tenantId, propertyId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return { property, identities, siteCount, latestOperation };
  }

  findByKey(
    tx: Prisma.TransactionClient,
    tenantId: string,
    idempotencyKeyHash: string,
  ) {
    return tx.propertyDeletionOperation.findUnique({
      where: { tenantId_idempotencyKeyHash: { tenantId, idempotencyKeyHash } },
    });
  }

  findActive(
    tx: Prisma.TransactionClient,
    tenantId: string,
    propertyId: string,
  ) {
    return tx.propertyDeletionOperation.findFirst({
      where: {
        tenantId,
        propertyId,
        state: { notIn: ['ABORTED', 'COMPLETED'] },
      },
    });
  }

  async createPrepared(
    tx: Prisma.TransactionClient,
    data: {
      tenantId: string;
      propertyId: string;
      actorUserId: string;
      idempotencyKeyHash: string;
      requestHash: string;
      expiresAt: Date;
    },
    captured: Awaited<
      ReturnType<PropertyDeletionEngineRepository['captureManifest']>
    >,
  ) {
    const operation = await tx.propertyDeletionOperation.create({
      data: {
        ...data,
        manifest: captured.manifest as unknown as Prisma.InputJsonValue,
        manifestHash: captured.manifestHash,
        attemptCount: 1,
      },
    });
    if (captured.manifest.resources.length)
      await tx.propertyDeletionResource.createMany({
        data: captured.manifest.resources.map((resource) => ({
          tenantId: data.tenantId,
          operationId: operation.id,
          imageId: resource.imageIds[0] ?? `orphan:${resource.evidence.id}`,
          imageIds: resource.imageIds,
          storageKey: resource.storageKey,
          backendId: resource.backendId,
          classification: resource.classification,
          allowedAction: resource.allowedAction,
          resourceKey: resource.resourceKey,
          evidence: resource.evidence,
        })),
      });
    const marked = await tx.property.updateMany({
      where: {
        id: data.propertyId,
        tenantId: data.tenantId,
        isActive: false,
        pendingDeletionOperationId: null,
      },
      data: { pendingDeletionOperationId: operation.id },
    });
    if (marked.count !== 1) throw new PropertyDeletionBlocked('CONFLICT');
    return operation;
  }

  updateOperation(
    tx: Prisma.TransactionClient,
    tenantId: string,
    id: string,
    data: Pick<
      Prisma.PropertyDeletionOperationUpdateInput,
      'state' | 'errorCode' | 'nextAttemptAt' | 'expiresAt' | 'attemptCount'
    >,
  ) {
    return tx.propertyDeletionOperation.update({
      where: { tenantId_id: { tenantId, id } },
      data: { ...data, version: { increment: 1 } },
    });
  }

  findMarker(
    tx: Prisma.TransactionClient,
    tenantId: string,
    propertyId: string,
  ) {
    return tx.property.findFirst({
      where: { id: propertyId, tenantId },
      select: { pendingDeletionOperationId: true },
    });
  }

  async assertContractHistoryClear(
    tx: Prisma.TransactionClient,
    tenantId: string,
    propertyId: string,
  ) {
    const property = await tx.property.findFirst({
      where: { id: propertyId, tenantId },
      select: { contractHistoryTrackedSince: true },
    });
    const history = await tx.propertyRentalContractAssociation.findFirst({
      where: { tenantId, propertyId },
      select: { id: true },
    });
    if (history) throw new PropertyDeletionBlocked('HISTORICAL_CONTRACTS');
    // 003 records when observation started, never proof of a genuinely new identity.
    const evidence = await tx.propertyContractHistoryEvidence.findUnique({
      where: { tenantId_propertyId: { tenantId, propertyId } },
    });
    const source = await tx.migrationSourceRef.findFirst({
      where: { entityId: propertyId, entityType: 'property' },
      select: { id: true },
    });
    if (
      !property?.contractHistoryTrackedSince ||
      source ||
      evidence?.origin !== 'VERIFIED_NEW_IDENTITY' ||
      evidence.coverageFrom?.getTime() !==
        property.contractHistoryTrackedSince.getTime() ||
      !evidence.evidenceRef ||
      !/^[a-f0-9]{64}$/.test(evidence.evidenceDigest ?? '')
    )
      throw new PropertyDeletionBlocked('HISTORY_UNVERIFIED');
  }

  releaseMarker(
    tx: Prisma.TransactionClient,
    tenantId: string,
    propertyId: string,
    operationId: string,
  ) {
    return tx.property.updateMany({
      where: {
        id: propertyId,
        tenantId,
        pendingDeletionOperationId: operationId,
      },
      data: { pendingDeletionOperationId: null },
    });
  }

  async lockOperation(
    tx: Prisma.TransactionClient,
    tenantId: string,
    id: string,
  ) {
    await tx.$queryRaw`SELECT "id" FROM "PropertyDeletionOperation" WHERE "id"=${id} AND "tenantId"=${tenantId} FOR UPDATE`;
    return tx.propertyDeletionOperation.findFirst({ where: { id, tenantId } });
  }

  event(
    tx: Prisma.TransactionClient,
    tenantId: string,
    actorUserId: string,
    type: PropertyDeletionEventType,
    operationId?: string,
    errorCode?: PropertyDeletionError,
  ) {
    return tx.propertyDeletionEvent.create({
      data: { tenantId, actorUserId, type, operationId, errorCode },
    });
  }

  async captureManifest(
    tx: Prisma.TransactionClient,
    tenantId: string,
    propertyId: string,
  ) {
    // Query children by root, not child tenant, to fail closed on inconsistent FKs.
    const options = { take: maxRows + 1, orderBy: { id: 'asc' as const } };
    const listings = await tx.propertyListing.findMany({
      where: { propertyId },
      select: { id: true, tenantId: true },
      ...options,
    });
    const prices = await tx.propertyPrice.findMany({
      where: { listing: { propertyId } },
      select: { id: true, tenantId: true },
      ...options,
    });
    const images = await tx.propertyImage.findMany({
      where: { propertyId },
      select: { id: true, tenantId: true, storageKey: true, url: true },
      ...options,
    });
    const features = await tx.propertyFeatureAssignment.findMany({
      where: { propertyId },
      select: { id: true, tenantId: true },
      ...options,
    });
    const accesses = await tx.propertyAgentAccess.findMany({
      where: { propertyId },
      select: { id: true, tenantId: true },
      ...options,
    });
    const refs = await tx.migrationSourceRef.findMany({
      where: { entityId: propertyId },
      select: { id: true, tenantId: true, entityType: true },
      ...options,
    });
    for (const rows of [listings, prices, images, features, accesses, refs]) {
      if (rows.length > maxRows)
        throw new PropertyDeletionBlocked('INVALID_MANIFEST');
      if (rows.some((row) => row.tenantId !== tenantId))
        throw new PropertyDeletionBlocked('TENANT_INTEGRITY');
    }
    if (
      refs.some((ref) => ref.entityType !== 'property') ||
      images.some(
        (image) =>
          !image.storageKey ||
          image.storageKey.length > 1024 ||
          /[:?#]/.test(image.storageKey) ||
          [...image.storageKey].some(
            (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
          ),
      )
    ) {
      throw new PropertyDeletionBlocked('INVALID_MANIFEST');
    }
    const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
    const manifest: DeletionManifest = {
      schemaVersion: 2,
      policyVersion: 'ownership-v1',
      tenantId,
      resources: await captureStorageManifest(tx, tenantId, propertyId, images),
      propertyId,
      listingIds: ids(listings),
      priceIds: ids(prices),
      imageIds: ids(images),
      featureAssignmentIds: ids(features),
      agentAccessIds: ids(accesses),
      sourceRefIds: ids(refs),
    };
    // V2 includes immutable acquisition/source evidence, without external URLs.
    const manifestHash = deletionHash(JSON.stringify(manifest));
    return { manifest, manifestHash, images };
  }

  async commitDeletion(
    tx: Prisma.TransactionClient,
    tenantId: string,
    operationId: string,
    propertyId: string,
    actorUserId: string,
    now: Date,
  ) {
    // MUST remain inside the transaction and before any delete/state advance.
    assertPropertyDeletionExecutionReleased();
    await tx.propertyDeletionOperation.update({
      where: { tenantId_id: { tenantId, id: operationId } },
      data: {
        state: 'DB_DELETED',
        dbDeletedAt: now,
        storageState: 'PENDING',
        webState: 'PENDING',
        version: { increment: 1 },
        errorCode: null,
      },
    });
    // pg adapter cannot deserialize PostgreSQL void; the function is unchanged.
    await tx.$queryRaw`SELECT property_identity_retire(${tenantId}, ${propertyId}, ${operationId})::text`;
    await enqueuePropertyWebTasks(tx, tenantId, operationId, propertyId);
    const deleted = await tx.property.deleteMany({
      where: {
        id: propertyId,
        tenantId,
        isActive: false,
        pendingDeletionOperationId: operationId,
      },
    });
    if (deleted.count !== 1) throw new PropertyDeletionBlocked('CONFLICT');
    await this.event(tx, tenantId, actorUserId, 'DB_DELETED', operationId);
    return tx.propertyDeletionOperation.findUniqueOrThrow({
      where: { tenantId_id: { tenantId, id: operationId } },
    });
  }

  async assertPreparedResources(
    tx: Prisma.TransactionClient,
    tenantId: string,
    operationId: string,
    manifest: DeletionManifest,
  ) {
    const rows = await tx.propertyDeletionResource.findMany({
      where: { tenantId, operationId },
    });
    if (
      rows.length !== manifest.resources.length ||
      manifest.resources.some(
        (r) =>
          !rows.some(
            (row) =>
              row.resourceKey === r.resourceKey &&
              row.classification === r.classification &&
              row.allowedAction === r.allowedAction &&
              row.backendId === r.backendId &&
              row.storageKey === r.storageKey &&
              row.cleanupState === 'NOT_STARTED' &&
              webDigest(row.evidence) === webDigest(r.evidence) &&
              webDigest(row.imageIds) === webDigest(r.imageIds),
          ),
      )
    )
      throw new PropertyDeletionBlocked('INVALID_MANIFEST');
  }

  async recordRejection(
    tenantId: string,
    actorId: string,
    code: PropertyDeletionError,
  ) {
    // No target Property ID or operation from untrusted/foreign context is persisted.
    const actor = await this.prisma.user.findFirst({
      where: { id: actorId, tenantId, isActive: true, role: 'TENANT_ADMIN' },
      select: { id: true },
    });
    if (!actor) return;
    await this.prisma.propertyDeletionEvent.create({
      data: {
        tenantId,
        actorUserId: actorId,
        type: 'REJECTED',
        errorCode: code,
      },
    });
  }

  async recoverExpired(
    tenantId: string,
    limit: number,
    abort: (
      tx: Prisma.TransactionClient,
      operation: import('../../../../generated/prisma/client').PropertyDeletionOperation,
    ) => Promise<unknown>,
  ) {
    const candidates = await this.prisma.propertyDeletionOperation.findMany({
      where: {
        tenantId,
        dbDeletedAt: null,
        state: { in: ['PREPARED', 'FAILED'] },
        expiresAt: { lte: new Date() },
      },
      select: { id: true, propertyId: true },
      orderBy: { expiresAt: 'asc' },
      take: limit,
    });
    let recovered = 0;
    for (const candidate of candidates) {
      await this.withLocks(
        tenantId,
        'system:property-deletion-recovery',
        candidate.propertyId,
        async (tx) => {
          const operation = await this.lockOperation(
            tx,
            tenantId,
            candidate.id,
          );
          if (
            operation &&
            !operation.dbDeletedAt &&
            ['PREPARED', 'FAILED'].includes(operation.state) &&
            operation.expiresAt <= new Date()
          ) {
            await abort(tx, operation);
            recovered++;
          }
        },
      );
    }
    return { recovered };
  }
}
