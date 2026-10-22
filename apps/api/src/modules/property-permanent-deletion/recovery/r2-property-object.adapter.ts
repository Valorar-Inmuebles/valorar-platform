import {
  DeleteObjectCommand,
  HeadObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { getStorageConfig } from '../../storage/storage.config';
import { storageDigest } from '../../storage/property-storage.types';
import { webDigest } from '../web/property-web.protocol';
import {
  type ObjectIdentity,
  type ObjectObservation,
  type PropertyDeletionObjectPort,
  RecoveryError,
} from './property-recovery.protocol';

type DeleteIntent = {
  outcome: 'DELETE_ISSUED';
  identityDigest: string;
  observedReceipt: string;
  idempotencyDigest: string;
};

/** R2 does not offer an accredited conditional DeleteObject. The ordinary
 * DELETE path requires an independently verified single-writer credential
 * boundary; the production binding remains OFF until that is established.
 */
@Injectable()
export class R2PropertyObjectAdapter implements PropertyDeletionObjectPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exclusiveWritersVerified = false,
  ) {}

  private async authorize(identity: ObjectIdentity) {
    const config = getStorageConfig();
    const endpoint = new URL(config.endpoint);
    if (
      endpoint.protocol !== 'https:' ||
      !/^[a-z0-9-]+\.r2\.cloudflarestorage\.com$/.test(endpoint.hostname) ||
      identity.namespace !== config.bucket ||
      identity.backendId !==
        storageDigest(JSON.stringify([endpoint.href, config.bucket])) ||
      !/^owned-v1\/[a-f0-9-]{36}\.(jpg|png|webp|gif)$/.test(
        identity.storageKey,
      ) ||
      identity.storageKey.split('/')[1]?.split('.')[0] !==
        identity.generation.replace(/^acquisition-v1:/, '') ||
      !identity.generation.startsWith('acquisition-v1:')
    )
      throw new RecoveryError('STORAGE_AMBIGUOUS');
    const id = identity.generation.slice('acquisition-v1:'.length);
    const [intent, operation, resource] = await Promise.all([
      this.prisma.storageUploadIntent.findFirst({
        where: {
          id,
          tenantId: identity.tenantId,
          propertyId: identity.propertyId,
          backendId: identity.backendId,
          namespace: identity.namespace,
          storageKey: identity.storageKey,
          generation: identity.generation,
          origin: 'CONTROLLED_UPLOAD',
          state: 'SETTLED',
          exclusive: true,
        },
      }),
      this.prisma.propertyDeletionOperation.findFirst({
        where: {
          id: identity.operationId,
          tenantId: identity.tenantId,
          propertyId: identity.propertyId,
          dbDeletedAt: { not: null },
        },
        select: {
          id: true,
          recoveryLeaseToken: true,
          recoveryLeaseUntil: true,
        },
      }),
      this.prisma.propertyDeletionResource.findFirst({
        where: {
          tenantId: identity.tenantId,
          operationId: identity.operationId,
          resourceKey: identity.resourceKey,
          backendId: identity.backendId,
          storageKey: identity.storageKey,
          classification: 'OWNED_EXCLUSIVE',
          allowedAction: 'DELETE_AFTER_DB_COMMIT',
        },
        select: { id: true, cleanupState: true, cleanupEvidence: true },
      }),
    ]);
    if (
      !intent?.settledAt ||
      !intent.receiptDigest ||
      !intent.contentDigest ||
      !operation ||
      !resource ||
      storageDigest(
        JSON.stringify([
          intent.requestHash,
          intent.contentDigest,
          intent.receiptDigest,
          intent.exclusive,
        ]),
      ) !== identity.evidenceDigest ||
      storageDigest(
        JSON.stringify([
          'object-v1',
          identity.backendId,
          identity.storageKey,
          identity.generation,
        ]),
      ) !== identity.resourceKey
    )
      throw new RecoveryError('STORAGE_AMBIGUOUS');
    return {
      config,
      contentDigest: intent.contentDigest,
      id,
      operation,
      resource,
    };
  }

  private client(config: ReturnType<typeof getStorageConfig>) {
    return new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: true,
      maxAttempts: 1,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  private deleteIntent(
    value: unknown,
    identity: ObjectIdentity,
  ): DeleteIntent | null {
    const marker = value as Partial<DeleteIntent> | null;
    if (marker === null || marker === undefined) return null;
    if (
      marker.outcome !== 'DELETE_ISSUED' ||
      marker.identityDigest !== webDigest(identity) ||
      !/^[a-f0-9]{64}$/.test(marker.observedReceipt ?? '') ||
      marker.idempotencyDigest !==
        storageDigest(`${identity.operationId}:${identity.resourceKey}`)
    )
      throw new RecoveryError('STORAGE_AMBIGUOUS');
    return marker as DeleteIntent;
  }

  async inspect(identity: ObjectIdentity): Promise<ObjectObservation> {
    const { config, contentDigest, id, resource } =
      await this.authorize(identity);
    const client = this.client(config);
    try {
      const head = await client.send(
        new HeadObjectCommand({
          Bucket: config.bucket,
          Key: identity.storageKey,
        }),
      );
      const metadata = head.Metadata ?? {};
      if (
        metadata['valorar-acquisition-id'] !== id ||
        metadata['valorar-tenant-id'] !== identity.tenantId ||
        metadata['valorar-property-id'] !== identity.propertyId ||
        metadata['valorar-content-sha256'] !== contentDigest ||
        !head.ETag ||
        !Number.isSafeInteger(head.ContentLength) ||
        head.ContentLength! < 1
      )
        throw new RecoveryError('STORAGE_AMBIGUOUS');
      return {
        identityDigest: webDigest(identity),
        state: 'PRESENT',
        scope: 'PROVIDER_VERIFIED',
        receiptDigest: storageDigest(
          JSON.stringify([identity, head.ETag, head.ContentLength, metadata]),
        ),
      };
    } catch (error) {
      if (error instanceof RecoveryError) throw error;
      const status = (error as { $metadata?: { httpStatusCode?: number } })
        ?.$metadata?.httpStatusCode;
      if (status === 404 && this.exclusiveWritersVerified) {
        const marker = this.deleteIntent(resource.cleanupEvidence, identity);
        if (marker && resource.cleanupState === 'PENDING')
          return {
            identityDigest: webDigest(identity),
            state: 'ABSENT',
            scope: 'PROVIDER_VERIFIED',
            receiptDigest: storageDigest(
              JSON.stringify([marker, 'R2_HEAD_404_AFTER_DELETE_INTENT']),
            ),
          };
      }
      // Neither a bare 404 nor an ambiguous transport response is success.
      throw new RecoveryError('STORAGE_UNAVAILABLE');
    } finally {
      client.destroy();
    }
  }

  async deleteExact(
    identity: ObjectIdentity,
    idempotencyKey: string,
  ): Promise<void> {
    if (idempotencyKey !== `${identity.operationId}:${identity.resourceKey}`)
      throw new RecoveryError('STORAGE_AMBIGUOUS');
    if (!this.exclusiveWritersVerified)
      throw new RecoveryError('STORAGE_AMBIGUOUS');
    const { config, operation, resource } = await this.authorize(identity);
    if (
      !operation.recoveryLeaseToken ||
      !operation.recoveryLeaseUntil ||
      operation.recoveryLeaseUntil <= new Date() ||
      resource.cleanupState !== 'PENDING'
    )
      throw new RecoveryError('LEASE_LOST');
    const observed = await this.inspect(identity);
    if (observed.state === 'ABSENT') return; // Recorded earlier attempt; no duplicate DELETE.
    if (observed.state !== 'PRESENT')
      throw new RecoveryError('STORAGE_AMBIGUOUS');
    const existing = this.deleteIntent(resource.cleanupEvidence, identity);
    if (existing && existing.observedReceipt !== observed.receiptDigest)
      throw new RecoveryError('STORAGE_AMBIGUOUS');
    const marker: DeleteIntent = existing ?? {
      outcome: 'DELETE_ISSUED',
      identityDigest: webDigest(identity),
      observedReceipt: observed.receiptDigest,
      idempotencyDigest: storageDigest(idempotencyKey),
    };
    // Fence with the recovery lease and serialize marker writes. No SQL
    // transaction is held while contacting R2. An already-recorded marker is
    // only reusable for the exact same acquisition and HEAD observation.
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PropertyDeletionOperation" WHERE id=${identity.operationId} AND "tenantId"=${identity.tenantId} FOR UPDATE`;
      const current = await tx.propertyDeletionOperation.findFirst({
        where: {
          id: identity.operationId,
          tenantId: identity.tenantId,
          recoveryLeaseToken: operation.recoveryLeaseToken,
          recoveryLeaseUntil: { gt: new Date() },
          dbDeletedAt: { not: null },
          state: { not: 'COMPLETED' },
        },
      });
      if (!current) throw new RecoveryError('LEASE_LOST');
      const row = await tx.propertyDeletionResource.findFirst({
        where: {
          id: resource.id,
          tenantId: identity.tenantId,
          operationId: identity.operationId,
          resourceKey: identity.resourceKey,
          cleanupState: 'PENDING',
        },
      });
      if (!row) throw new RecoveryError('LEASE_LOST');
      const prior = this.deleteIntent(row.cleanupEvidence, identity);
      if (prior && prior.observedReceipt !== observed.receiptDigest)
        throw new RecoveryError('STORAGE_AMBIGUOUS');
      if (!prior)
        await tx.propertyDeletionResource.update({
          where: { id: row.id },
          data: { cleanupEvidence: marker },
        });
    });
    const client = this.client(config);
    try {
      // Safe only under the credential exclusivity boundary above: all managed
      // writers use create-only once and cannot write this retired key again.
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: identity.storageKey,
        }),
      );
    } catch {
      // The marker survives a lost response. The coordinator re-HEADs on retry.
      throw new RecoveryError('STORAGE_UNAVAILABLE');
    } finally {
      client.destroy();
    }
  }
}
