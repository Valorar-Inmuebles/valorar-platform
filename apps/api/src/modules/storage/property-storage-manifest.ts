import type { Prisma } from '../../../generated/prisma/client';
import { PropertyDeletionBlocked } from '../property-permanent-deletion/engine/property-deletion-engine.types';
import { imageLocatorDigest, storageDigest } from './property-storage.types';

export type StorageClassification =
  | 'OWNED_EXCLUSIVE'
  | 'SHARED_RETAINED'
  | 'EXTERNAL_REFERENCE'
  | 'STATIC_DEMO';
export interface StorageManifestResource {
  resourceKey: string;
  classification: StorageClassification;
  allowedAction: 'DELETE_AFTER_DB_COMMIT' | 'RETAIN';
  state: 'NOT_STARTED';
  backendId: string | null;
  namespace: string | null;
  storageKey: string;
  generation: string | null;
  imageIds: string[];
  evidence: { id: string; digest: string; source: string; recordedAt: string };
}

/** Caller holds the root lock. No network calls or ownership inference from URLs. */
export async function captureStorageManifest(
  tx: Prisma.TransactionClient,
  tenantId: string,
  propertyId: string,
  images: {
    id: string;
    tenantId: string;
    storageKey: string;
    url: string | null;
  }[],
): Promise<StorageManifestResource[]> {
  const unknown = () => {
    throw new PropertyDeletionBlocked('OWNERSHIP_UNVERIFIED');
  };
  const coverage = await tx.propertyStorageCoverage.findFirst({
    where: { tenantId, propertyId },
  });
  if (!coverage) return unknown();
  await tx.$queryRaw`SELECT id FROM "StorageUploadIntent" WHERE "tenantId"=${tenantId} AND "propertyId"=${propertyId} ORDER BY id FOR UPDATE`;
  const intents = await tx.storageUploadIntent.findMany({
    where: { tenantId, propertyId },
    orderBy: { id: 'asc' },
    take: 1001,
  });
  const proofs = await tx.propertyImageProvenance.findMany({
    where: { tenantId, propertyId },
    take: 1001,
  });
  if (intents.length > 1000 || proofs.length > 1000)
    throw new PropertyDeletionBlocked('INVALID_MANIFEST');
  const resources = new Map<string, StorageManifestResource>();
  const byKey = new Map(intents.map((intent) => [intent.storageKey, intent]));
  for (const intent of intents) {
    if (
      intent.origin !== 'CONTROLLED_UPLOAD' ||
      intent.state !== 'SETTLED' ||
      !intent.settledAt ||
      !intent.receiptDigest ||
      !intent.contentDigest ||
      !intent.generation ||
      !intent.backendId ||
      !intent.namespace ||
      !intent.storageKey.startsWith(`owned-v1/${intent.id}.`)
    )
      return unknown();
    // Coverage is established by the root INSERT trigger before an intent can
    // reference it. Client/DB clocks are not a reliable causal ordering proof.
    const linked = images.filter(
      (image) => image.storageKey === intent.storageKey,
    );
    // An unlinked owned object remains in the manifest; it is never forgotten.
    if (
      linked.some(
        (image) =>
          image.url !== intent.publicUrl || image.tenantId !== tenantId,
      ) ||
      (intent.exclusive && linked.length > 1)
    )
      return unknown();
    const resourceKey = storageDigest(
      JSON.stringify([
        'object-v1',
        intent.backendId,
        intent.storageKey,
        intent.generation,
      ]),
    );
    resources.set(resourceKey, {
      resourceKey,
      classification: intent.exclusive ? 'OWNED_EXCLUSIVE' : 'SHARED_RETAINED',
      allowedAction: intent.exclusive ? 'DELETE_AFTER_DB_COMMIT' : 'RETAIN',
      state: 'NOT_STARTED',
      backendId: intent.backendId,
      namespace: intent.namespace,
      storageKey: intent.storageKey,
      generation: intent.generation,
      imageIds: linked.map((image) => image.id).sort(),
      evidence: {
        id: intent.id,
        digest: storageDigest(
          JSON.stringify([
            intent.requestHash,
            intent.contentDigest,
            intent.receiptDigest,
            intent.exclusive,
          ]),
        ),
        source: intent.origin,
        recordedAt: intent.settledAt.toISOString(),
      },
    });
  }
  for (const image of [...images].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  )) {
    if (byKey.has(image.storageKey)) continue;
    const proof = proofs.find((candidate) => candidate.imageId === image.id);
    if (
      !proof ||
      proof.locatorDigest !== imageLocatorDigest(image.storageKey, image.url) ||
      !['EXTERNAL_REFERENCE', 'STATIC_DEMO'].includes(proof.classification) ||
      !proof.sourceRef ||
      !/^[a-f0-9]{64}$/.test(proof.evidenceDigest)
    )
      return unknown();
    const resourceKey = storageDigest(
      JSON.stringify([
        'reference-v1',
        proof.classification,
        proof.locatorDigest,
      ]),
    );
    const existing = resources.get(resourceKey);
    if (existing) {
      // Duplicate references need the same source evidence, not merely the same URL.
      if (
        existing.evidence.digest !== proof.evidenceDigest ||
        existing.evidence.source !== proof.sourceRef
      )
        return unknown();
      existing.imageIds.push(image.id);
      existing.imageIds.sort();
    } else
      resources.set(resourceKey, {
        resourceKey,
        classification: proof.classification as
          | 'EXTERNAL_REFERENCE'
          | 'STATIC_DEMO',
        allowedAction: 'RETAIN',
        state: 'NOT_STARTED',
        backendId: null,
        namespace: null,
        storageKey: '',
        generation: null,
        imageIds: [image.id],
        evidence: {
          id: proof.imageId,
          digest: proof.evidenceDigest,
          source: proof.sourceRef,
          recordedAt: proof.recordedAt.toISOString(),
        },
      });
  }
  return [...resources.values()].sort((a, b) =>
    a.resourceKey < b.resourceKey ? -1 : a.resourceKey > b.resourceKey ? 1 : 0,
  );
}
