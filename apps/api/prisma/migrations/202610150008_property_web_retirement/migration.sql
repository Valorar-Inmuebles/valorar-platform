BEGIN;
ALTER TABLE "PropertyDeletionOperation" ADD COLUMN "webPublicationRevision" INTEGER;
ALTER TABLE "PropertyDeletionOperation" ADD COLUMN "webSiteIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE TABLE "PropertyPublication" (
  "tenantId" TEXT PRIMARY KEY REFERENCES "Tenant"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision>=0)
);
CREATE TABLE "PropertyWebSite" (
  id TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  origins TEXT[] NOT NULL CHECK (cardinality(origins) BETWEEN 1 AND 8),
  "deploymentId" TEXT NOT NULL CHECK (length("deploymentId") BETWEEN 1 AND 128),
  "credentialRef" TEXT NOT NULL CHECK ("credentialRef" ~ '^[A-Z][A-Z0-9_]{1,100}$'),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PropertyWebSite_tenantId_id_key" ON "PropertyWebSite"("tenantId",id);
CREATE TABLE "PropertyDeletionWebTask" (
  id TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "operationId" TEXT NOT NULL,
  "siteId" TEXT NOT NULL,
  "propertyId" TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision>0),
  "retiredSlugs" TEXT[] NOT NULL CHECK (cardinality("retiredSlugs") BETWEEN 1 AND 1000),
  payload JSONB NOT NULL,
  "payloadDigest" TEXT NOT NULL CHECK ("payloadDigest" ~ '^[a-f0-9]{64}$'),
  state TEXT NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING','LEASED','RETRY','VERIFIED')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts>=0),
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leaseToken" TEXT,
  "leaseUntil" TIMESTAMP(3),
  "errorCode" TEXT CHECK ("errorCode" IN ('CONFIGURATION','AUTHORITY','DESTINATION','ACK_INVALID','VERIFICATION','LEASE_LOST')),
  ack JSONB,
  evidence JSONB,
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PropertyDeletionWebTask_tenantId_operationId_fkey" FOREIGN KEY ("tenantId","operationId") REFERENCES "PropertyDeletionOperation"("tenantId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PropertyDeletionWebTask_tenantId_siteId_fkey" FOREIGN KEY ("tenantId","siteId") REFERENCES "PropertyWebSite"("tenantId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK ((state='LEASED' AND "leaseToken" IS NOT NULL AND "leaseUntil" IS NOT NULL) OR (state<>'LEASED' AND "leaseToken" IS NULL AND "leaseUntil" IS NULL)),
  CHECK ((state='VERIFIED' AND ack IS NOT NULL AND evidence IS NOT NULL AND "verifiedAt" IS NOT NULL AND "errorCode" IS NULL) OR (state<>'VERIFIED' AND "verifiedAt" IS NULL))
);
CREATE UNIQUE INDEX "PropertyDeletionWebTask_operationId_siteId_key" ON "PropertyDeletionWebTask"("operationId","siteId");
CREATE INDEX "PropertyDeletionWebTask_state_nextAttemptAt_leaseUntil_idx" ON "PropertyDeletionWebTask"(state,"nextAttemptAt","leaseUntil");

CREATE FUNCTION property_web_site_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'PROPERTY_WEB_SITE_IMMUTABLE'; END IF;
  UPDATE "Tenant" SET id=id WHERE id=NEW."tenantId";
  IF EXISTS (SELECT 1 FROM "PropertyDeletionOperation" WHERE "tenantId"=NEW."tenantId" AND "dbDeletedAt" IS NOT NULL) THEN RAISE EXCEPTION 'PROPERTY_WEB_SITE_RECONCILIATION_REQUIRED'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyWebSite_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyWebSite" FOR EACH ROW EXECUTE FUNCTION property_web_site_guard();
CREATE FUNCTION property_publication_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'PROPERTY_PUBLICATION_IMMUTABLE'; END IF;
  IF TG_OP='UPDATE' AND (NEW."tenantId"<>OLD."tenantId" OR NEW.revision<>OLD.revision+1) THEN RAISE EXCEPTION 'PROPERTY_PUBLICATION_MONOTONIC'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyPublication_guard" BEFORE UPDATE OR DELETE ON "PropertyPublication" FOR EACH ROW EXECUTE FUNCTION property_publication_guard();

CREATE FUNCTION property_web_task_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'PROPERTY_WEB_TASK_IMMUTABLE'; END IF;
  IF TG_OP='UPDATE' AND ((to_jsonb(NEW)-'state'-'attempts'-'nextAttemptAt'-'leaseToken'-'leaseUntil'-'errorCode'-'ack'-'evidence'-'verifiedAt') IS DISTINCT FROM
    (to_jsonb(OLD)-'state'-'attempts'-'nextAttemptAt'-'leaseToken'-'leaseUntil'-'errorCode'-'ack'-'evidence'-'verifiedAt') OR OLD.state='VERIFIED') THEN RAISE EXCEPTION 'PROPERTY_WEB_TASK_IMMUTABLE'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "PropertyDeletionOperation" WHERE id=NEW."operationId" AND "tenantId"=NEW."tenantId" AND "propertyId"=NEW."propertyId"
    AND "dbDeletedAt" IS NOT NULL AND "webPublicationRevision"=NEW.revision AND NEW."siteId"=ANY("webSiteIds")) THEN RAISE EXCEPTION 'PROPERTY_WEB_TASK_CONTEXT'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyDeletionWebTask_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyDeletionWebTask" FOR EACH ROW EXECUTE FUNCTION property_web_task_guard();

CREATE FUNCTION property_web_completion_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD."webPublicationRevision" IS NOT NULL AND
    (NEW."webPublicationRevision",NEW."webSiteIds") IS DISTINCT FROM (OLD."webPublicationRevision",OLD."webSiteIds") THEN RAISE EXCEPTION 'PROPERTY_WEB_SNAPSHOT_IMMUTABLE'; END IF;
  IF NEW."webState"='SUCCEEDED' OR NEW.state='COMPLETED' THEN
    IF NEW."webPublicationRevision" IS NULL OR cardinality(NEW."webSiteIds")=0
      OR EXISTS (SELECT 1 FROM unnest(NEW."webSiteIds") site WHERE NOT EXISTS (SELECT 1 FROM "PropertyDeletionWebTask" t
        WHERE t."operationId"=NEW.id AND t."tenantId"=NEW."tenantId" AND t."siteId"=site AND t.revision=NEW."webPublicationRevision" AND t.state='VERIFIED'))
      OR EXISTS (SELECT 1 FROM "Property" WHERE id=NEW."propertyId") THEN RAISE EXCEPTION 'PROPERTY_WEB_VERIFICATION_REQUIRED'; END IF;
  END IF;
  -- Publication evidence cannot certify image CDN/optimizer withdrawal. E3B.5
  -- must provide that protocol before any exclusive-object operation completes.
  IF NEW.state='COMPLETED' AND EXISTS (SELECT 1 FROM "PropertyDeletionResource" WHERE "operationId"=NEW.id AND "allowedAction"='DELETE_AFTER_DB_COMMIT') THEN
    RAISE EXCEPTION 'PROPERTY_IMAGE_CACHE_VERIFICATION_REQUIRED';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyDeletionOperation_web_guard" BEFORE INSERT OR UPDATE ON "PropertyDeletionOperation" FOR EACH ROW EXECUTE FUNCTION property_web_completion_guard();

CREATE FUNCTION property_web_delete_commit_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "PropertyDeletionOperation" o WHERE o.id=OLD."pendingDeletionOperationId" AND o."tenantId"=OLD."tenantId"
    AND o."webPublicationRevision" IS NOT NULL AND cardinality(o."webSiteIds")>0
    AND NOT EXISTS (SELECT 1 FROM unnest(o."webSiteIds") site WHERE NOT EXISTS (SELECT 1 FROM "PropertyDeletionWebTask" t WHERE t."operationId"=o.id AND t."siteId"=site))) THEN
    RAISE EXCEPTION 'PROPERTY_WEB_OUTBOX_REQUIRED';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "Property_web_delete_commit_guard" AFTER DELETE ON "Property" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION property_web_delete_commit_guard();
COMMIT;
