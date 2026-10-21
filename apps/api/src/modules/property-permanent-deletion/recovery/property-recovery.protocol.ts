import type { DeletionManifest } from '../engine/property-deletion-engine.types';
import type { StorageManifestResource } from '../../storage/property-storage-manifest';
import { webDigest } from '../web/property-web.protocol';
import { storageDigest } from '../../storage/property-storage.types';

export type RecoveryErrorCode =
  | 'INVALID_MANIFEST'
  | 'OWNERSHIP_UNVERIFIED'
  | 'STORAGE_UNAVAILABLE'
  | 'STORAGE_AMBIGUOUS'
  | 'CACHE_PENDING'
  | 'WEB_PENDING'
  | 'LEASE_LOST'
  | 'CONTEXT';
export class RecoveryError extends Error {
  constructor(readonly code: RecoveryErrorCode) {
    super(code);
  }
}
export interface ObjectIdentity {
  tenantId: string;
  propertyId: string;
  operationId: string;
  resourceKey: string;
  backendId: string;
  namespace: string;
  storageKey: string;
  generation: string;
  evidenceDigest: string;
}
export interface ObjectObservation {
  identityDigest: string;
  state: 'PRESENT' | 'ABSENT' | 'UNKNOWN';
  receiptDigest: string;
  scope: 'SIMULATED' | 'PROVIDER_VERIFIED';
}
/** No implementation is bound in the application. Exact generation, create-once
 * namespace and conditional delete are mandatory, including concurrent retries. */
export interface PropertyDeletionObjectPort {
  inspect(identity: ObjectIdentity): Promise<ObjectObservation>;
  deleteExact(identity: ObjectIdentity, idempotencyKey: string): Promise<void>;
}
export interface ImageCacheReceipt {
  identityDigest: string;
  destinationsDigest: string;
  receiptDigest: string;
  scope: 'SIMULATED' | 'PROVIDER_VERIFIED';
  outcome: 'VERIFIED' | 'PENDING';
}
export interface PropertyDeletionImageCachePort {
  withdraw(
    identity: ObjectIdentity,
    destinations: PublicationDestination[],
    idempotencyKey: string,
  ): Promise<ImageCacheReceipt>;
}
export interface PublicationDestination {
  siteId: string;
  deploymentId: string;
  origins: string[];
}
export const digestPattern = /^[a-f0-9]{64}$/;
export function manifestV2(value: unknown, hash: string): DeletionManifest {
  try {
    const m = value as DeletionManifest;
    const resource = (r: StorageManifestResource): StorageManifestResource => ({
      resourceKey: r.resourceKey,
      classification: r.classification,
      allowedAction: r.allowedAction,
      state: r.state,
      backendId: r.backendId,
      namespace: r.namespace,
      storageKey: r.storageKey,
      generation: r.generation,
      imageIds: r.imageIds,
      evidence: {
        id: r.evidence.id,
        digest: r.evidence.digest,
        source: r.evidence.source,
        recordedAt: r.evidence.recordedAt,
      },
    });
    const reconstructed: DeletionManifest = {
      schemaVersion: m.schemaVersion,
      policyVersion: m.policyVersion,
      tenantId: m.tenantId,
      resources: m.resources.map(resource),
      propertyId: m.propertyId,
      listingIds: m.listingIds,
      priceIds: m.priceIds,
      imageIds: m.imageIds,
      featureAssignmentIds: m.featureAssignmentIds,
      agentAccessIds: m.agentAccessIds,
      sourceRefIds: m.sourceRefIds,
    };
    if (
      m.schemaVersion !== 2 ||
      m.policyVersion !== 'ownership-v1' ||
      !m.tenantId ||
      !m.propertyId ||
      m.resources.length > 1000 ||
      new Set(m.resources.map((r) => r.resourceKey)).size !==
        m.resources.length ||
      storageDigest(JSON.stringify(reconstructed)) !== hash ||
      webDigest(value) !== webDigest(reconstructed)
    )
      throw Error();
    for (const ids of [
      m.listingIds,
      m.priceIds,
      m.imageIds,
      m.featureAssignmentIds,
      m.agentAccessIds,
      m.sourceRefIds,
    ])
      if (
        !Array.isArray(ids) ||
        ids.length > 1000 ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => typeof id !== 'string' || !id)
      )
        throw Error();
    for (const r of m.resources)
      if (
        !digestPattern.test(r.resourceKey) ||
        r.state !== 'NOT_STARTED' ||
        !digestPattern.test(r.evidence.digest) ||
        !Array.isArray(r.imageIds) ||
        r.imageIds.some((id) => !m.imageIds.includes(id)) ||
        ![
          'OWNED_EXCLUSIVE',
          'SHARED_RETAINED',
          'EXTERNAL_REFERENCE',
          'STATIC_DEMO',
        ].includes(r.classification) ||
        r.allowedAction !==
          (r.classification === 'OWNED_EXCLUSIVE'
            ? 'DELETE_AFTER_DB_COMMIT'
            : 'RETAIN')
      )
        throw Error();
    return reconstructed;
  } catch {
    throw new RecoveryError('INVALID_MANIFEST');
  }
}
export function objectIdentity(
  m: DeletionManifest,
  operationId: string,
  r: StorageManifestResource,
): ObjectIdentity {
  if (
    r.classification !== 'OWNED_EXCLUSIVE' ||
    r.allowedAction !== 'DELETE_AFTER_DB_COMMIT' ||
    !r.backendId ||
    !r.namespace ||
    !r.generation ||
    !/^owned-v1\/[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(r.storageKey)
  )
    throw new RecoveryError('OWNERSHIP_UNVERIFIED');
  return {
    tenantId: m.tenantId,
    propertyId: m.propertyId,
    operationId,
    resourceKey: r.resourceKey,
    backendId: r.backendId,
    namespace: r.namespace,
    storageKey: r.storageKey,
    generation: r.generation,
    evidenceDigest: r.evidence.digest,
  };
}
