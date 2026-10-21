import type { PoolClient } from 'pg';

/** Synthetic proof only, inside a transaction that the calling test rolls back.
 * The site must have been registered before any post-DB operation in its tenant. */
export async function syntheticWebProof(
  client: PoolClient,
  tenantId: string,
  operationId: string,
  siteId: string,
) {
  await client.query(
    'UPDATE "PropertyDeletionOperation" SET "webPublicationRevision"=1,"webSiteIds"=ARRAY[$1] WHERE id=$2',
    [siteId, operationId],
  );
  await client.query(
    `INSERT INTO "PropertyDeletionWebTask" (id,"tenantId","operationId","siteId","propertyId",revision,"retiredSlugs",payload,"payloadDigest",state,ack,evidence,"verifiedAt") SELECT id||'-web',"tenantId",id,$1,"propertyId",1,ARRAY['synthetic-alias'],'{"synthetic":true}',repeat('a',64),'VERIFIED','{"synthetic":true}','{"synthetic":true}',now() FROM "PropertyDeletionOperation" WHERE id=$2 AND "tenantId"=$3`,
    [siteId, operationId, tenantId],
  );
}
