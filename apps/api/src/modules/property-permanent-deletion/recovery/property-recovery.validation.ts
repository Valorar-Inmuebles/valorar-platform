import type {
  Prisma,
  PropertyDeletionOperation,
} from '../../../../generated/prisma/client';
import { storageDigest } from '../../storage/property-storage.types';
import { webDigest } from '../web/property-web.protocol';
import {
  digestPattern,
  manifestV2,
  objectIdentity,
  RecoveryError,
} from './property-recovery.protocol';

/** Read-only authority check. Caller uses a repeatable snapshot or operation lock. */
export async function recoverySnapshot(
  tx: Prisma.TransactionClient,
  operation: PropertyDeletionOperation,
) {
  const { tenantId, propertyId, id } = operation;
  const manifest = manifestV2(operation.manifest, operation.manifestHash);
  const invalid = () => {
    throw new RecoveryError('OWNERSHIP_UNVERIFIED');
  };
  if (
    !operation.dbDeletedAt ||
    manifest.tenantId !== tenantId ||
    manifest.propertyId !== propertyId ||
    (await tx.property.count({ where: { id: propertyId } }))
  )
    throw new RecoveryError('CONTEXT');
  const reservations = await tx.propertyIdentityReservation.findMany({
    where: { tenantId, logicalPropertyId: propertyId },
  });
  if (
    !reservations.some(
      (r) => r.kind === 'PROPERTY_ID' && r.identityValue === propertyId,
    ) ||
    reservations.some((r) => r.state !== 'RETIRED' || r.operationId !== id)
  )
    throw new RecoveryError('CONTEXT');
  const refs = await tx.migrationSourceRef.findMany({
    where: { entityId: propertyId, entityType: 'property' },
  });
  if (
    webDigest(refs.map((r) => r.id).sort()) !==
      webDigest([...manifest.sourceRefIds].sort()) ||
    refs.some(
      (r) => r.tenantId !== tenantId || r.propertyDeletionOperationId !== id,
    )
  )
    throw new RecoveryError('CONTEXT');
  const history = await tx.propertyContractHistoryEvidence.findUnique({
    where: { tenantId_propertyId: { tenantId, propertyId } },
  });
  if (
    history?.origin !== 'VERIFIED_NEW_IDENTITY' ||
    !history.coverageFrom ||
    !history.evidenceDigest ||
    (await tx.propertyRentalContractAssociation.count({
      where: { tenantId, propertyId },
    }))
  )
    throw new RecoveryError('CONTEXT');
  if (
    !(await tx.propertyStorageCoverage.count({
      where: { tenantId, propertyId },
    }))
  )
    invalid();
  const intents = await tx.storageUploadIntent.findMany({
    where: { tenantId, propertyId },
  });
  if (
    intents.some(
      (i) => i.state !== 'SETTLED' || i.origin !== 'CONTROLLED_UPLOAD',
    ) ||
    intents.length !==
      manifest.resources.filter(
        (r) =>
          r.classification === 'OWNED_EXCLUSIVE' ||
          r.classification === 'SHARED_RETAINED',
      ).length
  )
    invalid();
  const resources = await tx.propertyDeletionResource.findMany({
    where: { tenantId, operationId: id },
    orderBy: { resourceKey: 'asc' },
  });
  if (resources.length !== manifest.resources.length)
    throw new RecoveryError('INVALID_MANIFEST');
  const proofs = await tx.propertyImageProvenance.findMany({
    where: { tenantId, propertyId },
  });
  const exclusiveKeys = manifest.resources
    .filter((r) => r.classification === 'OWNED_EXCLUSIVE')
    .map((r) => r.storageKey);
  if (
    exclusiveKeys.length &&
    ((await tx.propertyImage.count({
      where: { storageKey: { in: exclusiveKeys } },
    })) ||
      (await tx.developmentImage.count({
        where: { storageKey: { in: exclusiveKeys } },
      })))
  )
    invalid();
  for (const r of manifest.resources) {
    const row = resources.find((v) => v.resourceKey === r.resourceKey);
    if (
      !row ||
      row.storageKey !== r.storageKey ||
      row.backendId !== r.backendId ||
      row.allowedAction !== r.allowedAction ||
      row.classification !== r.classification ||
      webDigest(row.evidence) !== webDigest(r.evidence) ||
      webDigest(row.imageIds) !== webDigest(r.imageIds)
    )
      throw new RecoveryError('INVALID_MANIFEST');
    if (['OWNED_EXCLUSIVE', 'SHARED_RETAINED'].includes(r.classification)) {
      const intent = intents.find((i) => i.id === r.evidence.id);
      if (
        !intent ||
        !intent.settledAt ||
        !intent.receiptDigest ||
        !intent.contentDigest ||
        intent.backendId !== r.backendId ||
        intent.namespace !== r.namespace ||
        intent.storageKey !== r.storageKey ||
        intent.generation !== r.generation ||
        intent.exclusive !== (r.classification === 'OWNED_EXCLUSIVE') ||
        r.evidence.source !== intent.origin ||
        r.evidence.recordedAt !== intent.settledAt.toISOString() ||
        storageDigest(
          JSON.stringify([
            intent.requestHash,
            intent.contentDigest,
            intent.receiptDigest,
            intent.exclusive,
          ]),
        ) !== r.evidence.digest ||
        storageDigest(
          JSON.stringify([
            'object-v1',
            r.backendId,
            r.storageKey,
            r.generation,
          ]),
        ) !== r.resourceKey
      )
        invalid();
    } else {
      for (const imageId of r.imageIds) {
        const proof = proofs.find((p) => p.imageId === imageId);
        if (
          !proof ||
          proof.tenantId !== tenantId ||
          proof.propertyId !== propertyId ||
          proof.classification !== r.classification ||
          proof.evidenceDigest !== r.evidence.digest ||
          proof.sourceRef !== r.evidence.source ||
          storageDigest(
            JSON.stringify([
              'reference-v1',
              proof.classification,
              proof.locatorDigest,
            ]),
          ) !== r.resourceKey
        )
          invalid();
      }
      if (!r.imageIds.length) invalid();
    }
  }
  const tasks = await tx.propertyDeletionWebTask.findMany({
    where: { tenantId, operationId: id },
    include: { site: true },
    orderBy: { siteId: 'asc' },
  });
  const slugs = reservations
    .filter((r) => r.kind === 'SLUG')
    .map((r) => r.identityValue)
    .sort();
  if (
    !tasks.length ||
    webDigest(tasks.map((t) => t.siteId)) !==
      webDigest([...operation.webSiteIds].sort()) ||
    tasks.some(
      (t) =>
        t.propertyId !== propertyId ||
        t.revision !== operation.webPublicationRevision ||
        webDigest(t.payload) !== t.payloadDigest ||
        webDigest([...t.retiredSlugs].sort()) !== webDigest(slugs),
    )
  )
    throw new RecoveryError('CONTEXT');
  const destinations = tasks.map((t) => ({
    siteId: t.siteId,
    deploymentId: t.site.deploymentId,
    origins: t.site.origins,
  }));
  for (const row of resources.filter((r) => r.cleanupState === 'SUCCEEDED')) {
    const r = manifest.resources.find(
      (item) => item.resourceKey === row.resourceKey,
    )!;
    const receipt = row.cleanupEvidence as Record<string, unknown> | null;
    if (!receipt || receipt.resourceKey !== r.resourceKey)
      throw new RecoveryError('INVALID_MANIFEST');
    if (r.allowedAction === 'RETAIN') {
      if (
        receipt.outcome !== 'RETAINED' ||
        receipt.evidenceDigest !== r.evidence.digest
      )
        throw new RecoveryError('INVALID_MANIFEST');
    } else if (
      receipt.outcome !== 'ABSENT_AND_CACHES_VERIFIED' ||
      receipt.identityDigest !== webDigest(objectIdentity(manifest, id, r)) ||
      receipt.destinationsDigest !== webDigest(destinations) ||
      !digestPattern.test(String(receipt.absenceReceipt)) ||
      !digestPattern.test(String(receipt.cacheReceipt)) ||
      !['SIMULATED', 'PROVIDER_VERIFIED'].includes(String(receipt.scope))
    )
      throw new RecoveryError('INVALID_MANIFEST');
  }
  return { operation, manifest, resources, tasks, destinations };
}
