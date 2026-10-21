import type { Prisma } from '../../../../generated/prisma/client';
import {
  RetirementPayload,
  safeOrigin,
  webDigest,
  WebRetirementError,
} from './property-web.protocol';

export async function enqueuePropertyWebTasks(
  tx: Prisma.TransactionClient,
  tenantId: string,
  operationId: string,
  propertyId: string,
) {
  const operation = await tx.propertyDeletionOperation.findUniqueOrThrow({
    where: { tenantId_id: { tenantId, id: operationId } },
  });
  if (operation.propertyId !== propertyId || !operation.dbDeletedAt)
    throw new WebRetirementError('AUTHORITY');
  if (operation.webPublicationRevision !== null) {
    const count = await tx.propertyDeletionWebTask.count({
      where: {
        tenantId,
        operationId,
        revision: operation.webPublicationRevision,
      },
    });
    if (!count || count !== operation.webSiteIds.length)
      throw new WebRetirementError('AUTHORITY');
    return;
  }
  const sites = await tx.propertyWebSite.findMany({
    where: { tenantId },
    orderBy: { id: 'asc' },
    take: 101,
  });
  const reservations = await tx.propertyIdentityReservation.findMany({
    where: {
      tenantId,
      operationId,
      logicalPropertyId: propertyId,
      kind: 'SLUG',
      state: 'RETIRED',
    },
    orderBy: { identityValue: 'asc' },
    take: 1001,
  });
  const retiredSlugs = reservations.map((row) => row.identityValue);
  if (
    !sites.length ||
    sites.length > 100 ||
    !retiredSlugs.length ||
    retiredSlugs.length > 1000 ||
    retiredSlugs.some((slug) => !/^[a-z0-9-]{1,120}$/.test(slug))
  )
    throw new WebRetirementError('CONFIGURATION');
  for (const site of sites) site.origins.forEach(safeOrigin);
  const { revision } = await tx.propertyPublication.upsert({
    where: { tenantId },
    create: { tenantId, revision: 1 },
    update: { revision: { increment: 1 } },
  });
  await tx.propertyDeletionOperation.update({
    where: { tenantId_id: { tenantId, id: operationId } },
    data: {
      webPublicationRevision: revision,
      webSiteIds: sites.map((site) => site.id),
    },
  });
  for (const site of sites) {
    const taskId = webDigest([operationId, site.id]);
    const payload: RetirementPayload = {
      protocolVersion: 1,
      taskId,
      tenantId,
      operationId,
      propertyId,
      siteId: site.id,
      deploymentId: site.deploymentId,
      revision,
      retiredSlugs,
    };
    await tx.propertyDeletionWebTask.create({
      data: {
        id: taskId,
        tenantId,
        operationId,
        propertyId,
        siteId: site.id,
        revision,
        retiredSlugs,
        payload: payload as unknown as Prisma.InputJsonValue,
        payloadDigest: webDigest(payload),
        // PENDING is immediately eligible; never delay a fresh task because the
        // application clock is slightly ahead of the database clock.
        nextAttemptAt: new Date(0),
      },
    });
  }
}
