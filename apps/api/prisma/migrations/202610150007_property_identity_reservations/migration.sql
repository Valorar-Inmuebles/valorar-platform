BEGIN;

ALTER TABLE "PropertyDeletionOperation" ADD COLUMN "historicalInternalCode" TEXT;
ALTER TABLE "MigrationSourceRef" ADD COLUMN "propertyDeletionOperationId" TEXT;
ALTER TABLE "MigrationSourceRef" ADD CONSTRAINT "MigrationSourceRef_tenantId_propertyDeletionOperationId_fkey"
  FOREIGN KEY ("tenantId","propertyDeletionOperationId") REFERENCES "PropertyDeletionOperation"("tenantId",id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "PropertyDeletionOperation_pending_code_idx" ON "PropertyDeletionOperation"("tenantId","historicalInternalCode")
  WHERE "dbDeletedAt" IS NOT NULL AND state<>'COMPLETED';

CREATE TABLE "PropertyIdentityReservation" (
  id TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('PROPERTY_ID','SLUG','SOURCE')),
  namespace TEXT NOT NULL DEFAULT '',
  "identityValue" TEXT NOT NULL,
  "identityDigest" TEXT NOT NULL,
  "logicalPropertyId" TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (state IN ('CLAIMED','ACTIVE','RETIRED')),
  "operationId" TEXT,
  "claimToken" TEXT,
  "claimExpiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "retiredAt" TIMESTAMP(3),
  CONSTRAINT "PropertyIdentityReservation_operation_fkey" FOREIGN KEY ("tenantId","operationId")
    REFERENCES "PropertyDeletionOperation"("tenantId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK ((kind='SOURCE' AND length(namespace)>0) OR (kind<>'SOURCE' AND namespace='')),
  CHECK (kind<>'PROPERTY_ID' OR "identityValue"="logicalPropertyId"),
  CHECK ("identityDigest"=encode(sha256(convert_to('property-identity-v1:' || kind || ':' || namespace || ':' || "identityValue",'UTF8')),'hex')),
  CHECK ((state='RETIRED' AND "operationId" IS NOT NULL AND "retiredAt" IS NOT NULL AND "claimToken" IS NULL AND "claimExpiresAt" IS NULL)
    OR (state='ACTIVE' AND "operationId" IS NULL AND "retiredAt" IS NULL AND "claimToken" IS NULL AND "claimExpiresAt" IS NULL)
    OR (state='CLAIMED' AND "operationId" IS NULL AND "retiredAt" IS NULL AND "claimToken" IS NOT NULL AND "claimExpiresAt" IS NOT NULL))
);
CREATE UNIQUE INDEX "PropertyIdentityReservation_identity_key"
  ON "PropertyIdentityReservation"("tenantId",kind,namespace,"identityDigest");
-- Property IDs retain the global scope of Property's PK, even after its removal.
CREATE UNIQUE INDEX "PropertyIdentityReservation_global_id_key" ON "PropertyIdentityReservation"("identityValue") WHERE kind='PROPERTY_ID';
CREATE INDEX "PropertyIdentityReservation_tenantId_logicalPropertyId_idx" ON "PropertyIdentityReservation"("tenantId","logicalPropertyId");

CREATE FUNCTION property_identity_digest(k TEXT,n TEXT,v TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT encode(sha256(convert_to('property-identity-v1:' || k || ':' || n || ':' || v,'UTF8')),'hex')
$$;

-- Exact current identities only. No inference from URLs, metadata or import batches.
INSERT INTO "PropertyIdentityReservation"(id,"tenantId",kind,namespace,"identityValue","identityDigest","logicalPropertyId")
SELECT 'identity-v1:' || p.id || ':' || v.kind,p."tenantId",v.kind,'',v.value,property_identity_digest(v.kind,'',v.value),p.id
FROM "Property" p CROSS JOIN LATERAL (VALUES ('PROPERTY_ID',p.id),('SLUG',p.slug)) v(kind,value);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "MigrationSourceRef" r LEFT JOIN "Property" p ON p.id=r."entityId"
    WHERE r."entityType"='property' AND (p.id IS NULL OR p."tenantId"<>r."tenantId")) THEN
    RAISE EXCEPTION 'PROPERTY_SOURCE_BACKFILL_CONTEXT';
  END IF;
END $$;
INSERT INTO "PropertyIdentityReservation"(id,"tenantId",kind,namespace,"identityValue","identityDigest","logicalPropertyId")
SELECT 'identity-v1:source:' || id,"tenantId",'SOURCE',"sourceSystem","sourceId",property_identity_digest('SOURCE',"sourceSystem","sourceId"),"entityId"
FROM "MigrationSourceRef" WHERE "entityType"='property';

CREATE FUNCTION property_identity_reservation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'PROPERTY_IDENTITY_IMMUTABLE'; END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
    IF (to_jsonb(NEW)-'state'-'operationId'-'retiredAt'-'claimToken'-'claimExpiresAt') IS DISTINCT FROM
       (to_jsonb(OLD)-'state'-'operationId'-'retiredAt'-'claimToken'-'claimExpiresAt') OR OLD.state='RETIRED'
       OR NOT ((OLD.state='CLAIMED' AND NEW.state='ACTIVE' AND OLD."claimToken"=current_setting('valorar.identity_claim',true)
                 AND OLD."claimExpiresAt">clock_timestamp()) OR (OLD.state='ACTIVE' AND NEW.state='RETIRED')) THEN
      RAISE EXCEPTION 'PROPERTY_IDENTITY_IMMUTABLE';
    END IF;
  END IF;
  IF NEW.state='RETIRED' AND NOT EXISTS (SELECT 1 FROM "PropertyDeletionOperation" o
    WHERE o.id=NEW."operationId" AND o."tenantId"=NEW."tenantId" AND o."propertyId"=NEW."logicalPropertyId"
      AND o."dbDeletedAt" IS NOT NULL AND o.state NOT IN ('PREPARED','ABORTED')) THEN
    RAISE EXCEPTION 'PROPERTY_IDENTITY_RETIREMENT_CONTEXT';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyIdentityReservation_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyIdentityReservation"
FOR EACH ROW EXECUTE FUNCTION property_identity_reservation_guard();

-- Upsert is deliberately a write, not SELECT + advisory lock. Under repeatable
-- read a conflicting concurrent change aborts rather than using a stale snapshot.
CREATE FUNCTION property_identity_acquire(t TEXT,p TEXT,k TEXT,n TEXT,v TEXT,claim TEXT DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
DECLARE r "PropertyIdentityReservation"; fresh BOOLEAN;
BEGIN
  INSERT INTO "PropertyIdentityReservation"(id,"tenantId",kind,namespace,"identityValue","identityDigest","logicalPropertyId",state,"claimToken","claimExpiresAt")
  VALUES (gen_random_uuid()::text,t,k,n,v,property_identity_digest(k,n,v),p,
    CASE WHEN claim IS NULL THEN 'ACTIVE' ELSE 'CLAIMED' END,claim,CASE WHEN claim IS NOT NULL THEN clock_timestamp()+interval '15 minutes' END)
  ON CONFLICT ("tenantId",kind,namespace,"identityDigest") DO NOTHING RETURNING * INTO r;
  fresh:=FOUND;
  IF fresh THEN RETURN; END IF;
  UPDATE "PropertyIdentityReservation" SET id=id WHERE "tenantId"=t AND kind=k AND namespace=n AND "identityDigest"=property_identity_digest(k,n,v) RETURNING * INTO r;
  IF r.id IS NULL OR r."identityValue"<>v OR r."logicalPropertyId"<>p OR r.state='RETIRED' OR claim IS NOT NULL THEN
    RAISE EXCEPTION USING MESSAGE='PROPERTY_IDENTITY_RESERVED_' || k;
  END IF;
  IF r.state='CLAIMED' THEN
    IF r."claimToken" IS DISTINCT FROM current_setting('valorar.identity_claim',true) OR r."claimExpiresAt"<=clock_timestamp() THEN
      RAISE EXCEPTION 'PROPERTY_IDENTITY_CLAIM_REQUIRED';
    END IF;
    UPDATE "PropertyIdentityReservation" SET state='ACTIVE',"claimToken"=NULL,"claimExpiresAt"=NULL WHERE id=r.id;
  ELSIF NOT EXISTS (SELECT 1 FROM "Property" WHERE id=p AND "tenantId"=t) THEN
    RAISE EXCEPTION USING MESSAGE='PROPERTY_IDENTITY_RESERVED_' || k;
  END IF;
END $$;

CREATE FUNCTION property_identity_root_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD."pendingDeletionOperationId" IS NULL OR NOT EXISTS (SELECT 1 FROM "PropertyIdentityReservation"
      WHERE "tenantId"=OLD."tenantId" AND kind='PROPERTY_ID' AND "identityValue"=OLD.id
        AND state='RETIRED' AND "operationId"=OLD."pendingDeletionOperationId")
      OR EXISTS (SELECT 1 FROM "PropertyIdentityReservation" WHERE "tenantId"=OLD."tenantId" AND "logicalPropertyId"=OLD.id AND state<>'RETIRED') THEN
      RAISE EXCEPTION 'PROPERTY_IDENTITY_RETIREMENT_REQUIRED';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW."tenantId"<>OLD."tenantId") THEN RAISE EXCEPTION 'PROPERTY_IDENTITY_IMMUTABLE'; END IF;
  IF TG_OP='INSERT' OR NEW."internalCode" IS DISTINCT FROM OLD."internalCode" THEN
    -- Coordinates with E2's tenant lock; a write fences stale RR snapshots too.
    UPDATE "Tenant" SET id=id WHERE id=NEW."tenantId";
    IF NEW."internalCode" IS NOT NULL AND EXISTS (SELECT 1 FROM "PropertyDeletionOperation" WHERE "tenantId"=NEW."tenantId"
      AND "historicalInternalCode"=NEW."internalCode" AND "dbDeletedAt" IS NOT NULL AND state<>'COMPLETED') THEN
      RAISE EXCEPTION 'PROPERTY_IDENTITY_INTERNAL_CODE_PENDING';
    END IF;
  END IF;
  IF TG_OP='INSERT' THEN PERFORM property_identity_acquire(NEW."tenantId",NEW.id,'PROPERTY_ID','',NEW.id); END IF;
  IF TG_OP='INSERT' OR NEW.slug<>OLD.slug THEN PERFORM property_identity_acquire(NEW."tenantId",NEW.id,'SLUG','',NEW.slug); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Property_identity_guard" BEFORE INSERT OR UPDATE ON "Property" FOR EACH ROW EXECUTE FUNCTION property_identity_root_guard();
-- Run after immediate RI checks, preserving the contractual RESTRICT failure.
-- Raising here rolls back the entire statement (including any cascades).
CREATE TRIGGER zz_property_identity_delete_guard AFTER DELETE ON "Property" FOR EACH ROW EXECUTE FUNCTION property_identity_root_guard();

CREATE FUNCTION property_identity_source_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE root "Property";
BEGIN
  IF TG_OP<>'INSERT' AND OLD."entityType"='property' THEN
    IF TG_OP='DELETE' THEN RAISE EXCEPTION 'PROPERTY_SOURCE_IMMUTABLE'; END IF;
    IF (NEW."tenantId",NEW."entityType",NEW."entityId",NEW."sourceSystem",NEW."sourceId") IS DISTINCT FROM
       (OLD."tenantId",OLD."entityType",OLD."entityId",OLD."sourceSystem",OLD."sourceId") THEN RAISE EXCEPTION 'PROPERTY_SOURCE_IMMUTABLE'; END IF;
    IF OLD."propertyDeletionOperationId" IS NOT NULL AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'PROPERTY_SOURCE_IMMUTABLE'; END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  IF NEW."entityType"<>'property' THEN
    IF NEW."propertyDeletionOperationId" IS NOT NULL THEN RAISE EXCEPTION 'PROPERTY_SOURCE_CONTEXT'; END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO root FROM "Property" WHERE id=NEW."entityId" FOR UPDATE;
  IF NEW."propertyDeletionOperationId" IS NOT NULL THEN
    IF TG_OP='INSERT' OR NOT EXISTS (SELECT 1 FROM "PropertyIdentityReservation" WHERE "tenantId"=NEW."tenantId" AND kind='SOURCE'
      AND namespace=NEW."sourceSystem" AND "identityDigest"=property_identity_digest('SOURCE',NEW."sourceSystem",NEW."sourceId")
      AND "logicalPropertyId"=NEW."entityId" AND state='RETIRED' AND "operationId"=NEW."propertyDeletionOperationId") THEN RAISE EXCEPTION 'PROPERTY_SOURCE_CONTEXT'; END IF;
    RETURN NEW;
  END IF;
  IF root.id IS NULL OR root."tenantId"<>NEW."tenantId" THEN RAISE EXCEPTION 'PROPERTY_SOURCE_CONTEXT'; END IF;
  IF root."pendingDeletionOperationId" IS NOT NULL THEN RAISE EXCEPTION 'PROPERTY_DELETION_LOCKED'; END IF;
  PERFORM property_identity_acquire(NEW."tenantId",NEW."entityId",'SOURCE',NEW."sourceSystem",NEW."sourceId");
  RETURN NEW;
END $$;
CREATE TRIGGER "MigrationSourceRef_identity_guard" BEFORE INSERT OR UPDATE OR DELETE ON "MigrationSourceRef" FOR EACH ROW EXECUTE FUNCTION property_identity_source_guard();

-- Called only AFTER the fixed execution gate, in the future DELETE transaction.
CREATE FUNCTION property_identity_retire(t TEXT,p TEXT,o TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE root "Property";
BEGIN
  SELECT * INTO root FROM "Property" WHERE id=p AND "tenantId"=t FOR UPDATE;
  IF root.id IS NULL OR root."isActive" OR root."pendingDeletionOperationId" IS DISTINCT FROM o
    OR NOT EXISTS (SELECT 1 FROM "PropertyDeletionOperation" WHERE id=o AND "tenantId"=t AND "propertyId"=p AND state='DB_DELETED') THEN
    RAISE EXCEPTION 'PROPERTY_IDENTITY_RETIREMENT_CONTEXT';
  END IF;
  IF EXISTS (SELECT 1 FROM "PropertyIdentityReservation" WHERE "tenantId"=t AND "logicalPropertyId"=p AND state='CLAIMED') THEN RAISE EXCEPTION 'PROPERTY_IDENTITY_CLAIM_REQUIRED'; END IF;
  UPDATE "PropertyDeletionOperation" SET "historicalInternalCode"=root."internalCode" WHERE id=o AND "tenantId"=t;
  UPDATE "PropertyIdentityReservation" SET state='RETIRED',"operationId"=o,"retiredAt"=CURRENT_TIMESTAMP
    WHERE "tenantId"=t AND "logicalPropertyId"=p AND state='ACTIVE';
  UPDATE "MigrationSourceRef" SET "propertyDeletionOperationId"=o
    WHERE "tenantId"=t AND "entityType"='property' AND "entityId"=p AND "propertyDeletionOperationId" IS NULL;
END $$;

-- Protect the root tombstone itself from deletion or identity reassignment.
CREATE FUNCTION property_identity_operation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' AND OLD."dbDeletedAt" IS NOT NULL THEN RAISE EXCEPTION 'PROPERTY_TOMBSTONE_IMMUTABLE'; END IF;
  IF TG_OP='UPDATE' AND OLD."dbDeletedAt" IS NOT NULL AND
    (NEW."tenantId",NEW."propertyId",NEW."dbDeletedAt") IS DISTINCT FROM (OLD."tenantId",OLD."propertyId",OLD."dbDeletedAt") THEN
    RAISE EXCEPTION 'PROPERTY_TOMBSTONE_IMMUTABLE';
  END IF;
  IF TG_OP='UPDATE' AND OLD."historicalInternalCode" IS NOT NULL AND NEW."historicalInternalCode" IS DISTINCT FROM OLD."historicalInternalCode" THEN RAISE EXCEPTION 'PROPERTY_TOMBSTONE_IMMUTABLE'; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  IF NEW."dbDeletedAt" IS NOT NULL AND (TG_OP='INSERT' OR OLD."dbDeletedAt" IS NULL) THEN UPDATE "Tenant" SET id=id WHERE id=NEW."tenantId"; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyDeletionOperation_identity_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyDeletionOperation" FOR EACH ROW EXECUTE FUNCTION property_identity_operation_guard();

CREATE FUNCTION property_identity_retirement_commit_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Property" WHERE id=NEW."logicalPropertyId") THEN
    RAISE EXCEPTION 'PROPERTY_IDENTITY_RETIREMENT_REQUIRES_DELETE_COMMIT';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "PropertyIdentityReservation_retirement_commit_guard"
AFTER INSERT OR UPDATE ON "PropertyIdentityReservation" DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (NEW.state='RETIRED') EXECUTE FUNCTION property_identity_retirement_commit_guard();

COMMIT;
