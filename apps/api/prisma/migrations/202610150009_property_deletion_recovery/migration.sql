BEGIN;
ALTER TYPE "PropertyDeletionEventType" ADD VALUE 'CLEANUP_PROGRESS';
ALTER TYPE "PropertyDeletionEventType" ADD VALUE 'COMPLETED';
ALTER TABLE "PropertyDeletionOperation" ADD COLUMN "recoveryLeaseToken" TEXT,
  ADD COLUMN "recoveryLeaseUntil" TIMESTAMP(3), ADD COLUMN "recoveryError" TEXT,
  ADD CONSTRAINT "PropertyDeletionOperation_recovery_lease_check" CHECK (("recoveryLeaseToken" IS NULL)=("recoveryLeaseUntil" IS NULL)),
  ADD CONSTRAINT "PropertyDeletionOperation_recovery_error_check" CHECK ("recoveryError" IN ('INVALID_MANIFEST','OWNERSHIP_UNVERIFIED','STORAGE_UNAVAILABLE','STORAGE_AMBIGUOUS','CACHE_PENDING','WEB_PENDING','LEASE_LOST','CONTEXT'));
ALTER TABLE "PropertyDeletionResource" ADD COLUMN "cleanupEvidence" JSONB;

CREATE FUNCTION property_recovery_operation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."dbDeletedAt" IS NOT NULL AND (NEW."tenantId",NEW."propertyId",NEW.manifest,NEW."manifestHash",NEW."dbDeletedAt",NEW."actorUserId") IS DISTINCT FROM
    (OLD."tenantId",OLD."propertyId",OLD.manifest,OLD."manifestHash",OLD."dbDeletedAt",OLD."actorUserId") THEN RAISE EXCEPTION 'PROPERTY_RECOVERY_SNAPSHOT_IMMUTABLE'; END IF;
  IF OLD.state='COMPLETED' AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'PROPERTY_RECOVERY_COMPLETED_IMMUTABLE'; END IF;
  IF NEW.state='COMPLETED' AND EXISTS(SELECT 1 FROM "PropertyDeletionResource" WHERE "operationId"=NEW.id AND ("cleanupState"<>'SUCCEEDED' OR "cleanupEvidence" IS NULL)) THEN RAISE EXCEPTION 'PROPERTY_RECOVERY_RESOURCES_REQUIRED'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyDeletionOperation_recovery_guard" BEFORE UPDATE ON "PropertyDeletionOperation" FOR EACH ROW EXECUTE FUNCTION property_recovery_operation_guard();
CREATE FUNCTION property_recovery_resource_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'PROPERTY_RECOVERY_RESOURCE_IMMUTABLE'; END IF;
  IF OLD."cleanupState"='SUCCEEDED' OR
    (to_jsonb(NEW)-'cleanupState'-'cleanupEvidence'-'attemptCount'-'errorCode'-'updatedAt') IS DISTINCT FROM
    (to_jsonb(OLD)-'cleanupState'-'cleanupEvidence'-'attemptCount'-'errorCode'-'updatedAt') THEN RAISE EXCEPTION 'PROPERTY_RECOVERY_RESOURCE_IMMUTABLE'; END IF;
  IF NEW."cleanupState"<>'NOT_STARTED' AND NOT EXISTS(SELECT 1 FROM "PropertyDeletionOperation" WHERE id=NEW."operationId" AND "tenantId"=NEW."tenantId" AND "dbDeletedAt" IS NOT NULL) THEN RAISE EXCEPTION 'PROPERTY_RECOVERY_POST_COMMIT_REQUIRED'; END IF;
  IF NEW."cleanupState"='SUCCEEDED' AND (NEW."cleanupEvidence" IS NULL OR NEW."cleanupEvidence"->>'resourceKey' IS DISTINCT FROM NEW."resourceKey") THEN RAISE EXCEPTION 'PROPERTY_RECOVERY_EVIDENCE_REQUIRED'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyDeletionResource_recovery_guard" BEFORE UPDATE OR DELETE ON "PropertyDeletionResource" FOR EACH ROW EXECUTE FUNCTION property_recovery_resource_guard();

-- Preserve E3B.4 checks, replacing only the unconditional physical-resource stop
-- with a required exact-object and image-cache receipt. No deployed adapter emits it.
CREATE OR REPLACE FUNCTION property_web_completion_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD."webPublicationRevision" IS NOT NULL AND
    (NEW."webPublicationRevision",NEW."webSiteIds") IS DISTINCT FROM (OLD."webPublicationRevision",OLD."webSiteIds") THEN RAISE EXCEPTION 'PROPERTY_WEB_SNAPSHOT_IMMUTABLE'; END IF;
  IF NEW."webState"='SUCCEEDED' OR NEW.state='COMPLETED' THEN
    IF NEW."webPublicationRevision" IS NULL OR cardinality(NEW."webSiteIds")=0
      OR EXISTS (SELECT 1 FROM unnest(NEW."webSiteIds") site WHERE NOT EXISTS (SELECT 1 FROM "PropertyDeletionWebTask" t
        WHERE t."operationId"=NEW.id AND t."tenantId"=NEW."tenantId" AND t."siteId"=site AND t.revision=NEW."webPublicationRevision" AND t.state='VERIFIED'))
      OR EXISTS (SELECT 1 FROM "Property" WHERE id=NEW."propertyId") THEN RAISE EXCEPTION 'PROPERTY_WEB_VERIFICATION_REQUIRED'; END IF;
  END IF;
  IF NEW.state='COMPLETED' AND EXISTS (SELECT 1 FROM "PropertyDeletionResource" WHERE "operationId"=NEW.id AND "allowedAction"='DELETE_AFTER_DB_COMMIT' AND
    ("cleanupState"<>'SUCCEEDED' OR "cleanupEvidence"->>'outcome' IS DISTINCT FROM 'ABSENT_AND_CACHES_VERIFIED' OR "cleanupEvidence"->>'resourceKey' IS DISTINCT FROM "resourceKey")) THEN
    RAISE EXCEPTION 'PROPERTY_IMAGE_CACHE_VERIFICATION_REQUIRED';
  END IF;
  RETURN NEW;
END $$;
COMMIT;
