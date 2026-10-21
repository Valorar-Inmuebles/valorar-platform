BEGIN;

CREATE TYPE "PropertyDeletionState" AS ENUM ('PREPARED', 'DB_DELETED', 'STORAGE_PENDING', 'COMPLETED', 'FAILED', 'ABORTED');
CREATE TYPE "PropertyDeletionCleanupState" AS ENUM ('NOT_STARTED', 'PENDING', 'SUCCEEDED', 'FAILED');
CREATE TYPE "PropertyDeletionError" AS ENUM ('CAPABILITY_DISABLED', 'PROPERTY_ACTIVE', 'HAS_LINKED_CONTRACTS', 'CONTEXT_DENIED', 'NOT_FOUND', 'INVALID_MANIFEST', 'TENANT_INTEGRITY', 'CONFLICT', 'E3_NOT_READY', 'TRANSACTION_FAILED', 'EXPIRED');
CREATE TYPE "PropertyDeletionEventType" AS ENUM ('PREPARED', 'REPLAYED', 'EXECUTION_BLOCKED', 'DB_DELETED', 'FAILED', 'RETRIED', 'ABORTED', 'REJECTED');

CREATE TABLE "PropertyDeletionOperation" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "propertyId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "idempotencyKeyHash" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "state" "PropertyDeletionState" NOT NULL DEFAULT 'PREPARED',
  "manifest" JSONB NOT NULL,
  "manifestHash" TEXT NOT NULL,
  "attemptCount" INTEGER NOT NULL DEFAULT 0 CHECK ("attemptCount" >= 0),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "errorCode" "PropertyDeletionError",
  "storageState" "PropertyDeletionCleanupState" NOT NULL DEFAULT 'NOT_STARTED',
  "webState" "PropertyDeletionCleanupState" NOT NULL DEFAULT 'NOT_STARTED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "nextAttemptAt" TIMESTAMP(3),
  "dbDeletedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "PropertyDeletionOperation_phase_check" CHECK (
    ("state" IN ('PREPARED','ABORTED') AND "dbDeletedAt" IS NULL AND "completedAt" IS NULL)
    OR ("state" IN ('DB_DELETED','STORAGE_PENDING') AND "dbDeletedAt" IS NOT NULL AND "completedAt" IS NULL)
    OR ("state" = 'FAILED' AND "completedAt" IS NULL)
    OR ("state" = 'COMPLETED' AND "dbDeletedAt" IS NOT NULL AND "completedAt" IS NOT NULL AND "storageState"='SUCCEEDED' AND "webState"='SUCCEEDED')
  ),
  CONSTRAINT "PropertyDeletionOperation_pre_db_cleanup_check" CHECK (
    "dbDeletedAt" IS NOT NULL OR ("storageState"='NOT_STARTED' AND "webState"='NOT_STARTED')
  )
);
CREATE UNIQUE INDEX "PropertyDeletionOperation_tenantId_id_key" ON "PropertyDeletionOperation"("tenantId","id");
CREATE UNIQUE INDEX "PropertyDeletionOperation_tenantId_idempotencyKeyHash_key" ON "PropertyDeletionOperation"("tenantId","idempotencyKeyHash");
CREATE UNIQUE INDEX "PropertyDeletionOperation_active_property_key" ON "PropertyDeletionOperation"("tenantId","propertyId") WHERE "state" NOT IN ('ABORTED','COMPLETED');
CREATE INDEX "PropertyDeletionOperation_tenantId_state_expiresAt_idx" ON "PropertyDeletionOperation"("tenantId","state","expiresAt");

CREATE TABLE "PropertyDeletionResource" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "operationId" TEXT NOT NULL,
  "imageId" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "backendId" TEXT,
  "classification" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  "cleanupState" "PropertyDeletionCleanupState" NOT NULL DEFAULT 'NOT_STARTED',
  "attemptCount" INTEGER NOT NULL DEFAULT 0 CHECK ("attemptCount" >= 0),
  "errorCode" "PropertyDeletionError",
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PropertyDeletionResource_tenantId_operationId_fkey" FOREIGN KEY ("tenantId","operationId") REFERENCES "PropertyDeletionOperation"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PropertyDeletionResource_operationId_imageId_key" ON "PropertyDeletionResource"("operationId","imageId");
CREATE INDEX "PropertyDeletionResource_tenantId_operationId_idx" ON "PropertyDeletionResource"("tenantId","operationId");

CREATE TABLE "PropertyDeletionEvent" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "operationId" TEXT,
  "actorUserId" TEXT NOT NULL,
  "type" "PropertyDeletionEventType" NOT NULL,
  "errorCode" "PropertyDeletionError",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PropertyDeletionEvent_tenantId_operationId_fkey" FOREIGN KEY ("tenantId","operationId") REFERENCES "PropertyDeletionOperation"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "PropertyDeletionEvent_tenantId_operationId_createdAt_idx" ON "PropertyDeletionEvent"("tenantId","operationId","createdAt");

ALTER TABLE "Property" ADD COLUMN "pendingDeletionOperationId" TEXT;
ALTER TABLE "Property" ADD CONSTRAINT "Property_tenantId_pendingDeletionOperationId_fkey" FOREIGN KEY ("tenantId","pendingDeletionOperationId") REFERENCES "PropertyDeletionOperation"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Replace atomically; preserve every existing contract and reference.
ALTER TABLE "RentalContract" DROP CONSTRAINT "RentalContract_propertyId_fkey";
ALTER TABLE "RentalContract" ADD CONSTRAINT "RentalContract_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "RentalContract_propertyId_idx" ON "RentalContract"("propertyId");

CREATE FUNCTION property_deletion_root_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE operation_state "PropertyDeletionState";
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."pendingDeletionOperationId" IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_INVALID_MARKER';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD."pendingDeletionOperationId" IS NOT NULL THEN
    SELECT state INTO operation_state FROM "PropertyDeletionOperation"
      WHERE id=OLD."pendingDeletionOperationId" AND "tenantId"=OLD."tenantId" AND "propertyId"=OLD.id;
    IF TG_OP = 'DELETE' THEN
      IF operation_state IS DISTINCT FROM 'DB_DELETED' OR OLD."isActive" THEN
        RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_LOCKED';
      END IF;
      RETURN OLD;
    END IF;
    IF NEW."pendingDeletionOperationId" IS DISTINCT FROM OLD."pendingDeletionOperationId" THEN
      IF NEW."pendingDeletionOperationId" IS NOT NULL OR operation_state IS DISTINCT FROM 'ABORTED'
        OR (to_jsonb(NEW)-'pendingDeletionOperationId'-'updatedAt') IS DISTINCT FROM (to_jsonb(OLD)-'pendingDeletionOperationId'-'updatedAt') THEN
        RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_LOCKED';
      END IF;
    ELSIF (to_jsonb(NEW)-'updatedAt') IS DISTINCT FROM (to_jsonb(OLD)-'updatedAt') THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_LOCKED';
    END IF;
  ELSIF TG_OP = 'UPDATE' AND NEW."pendingDeletionOperationId" IS NOT NULL THEN
    IF NEW."isActive" OR (to_jsonb(NEW)-'pendingDeletionOperationId'-'updatedAt') IS DISTINCT FROM (to_jsonb(OLD)-'pendingDeletionOperationId'-'updatedAt')
      OR NOT EXISTS (SELECT 1 FROM "PropertyDeletionOperation" WHERE id=NEW."pendingDeletionOperationId" AND "tenantId"=NEW."tenantId" AND "propertyId"=NEW.id AND state='PREPARED') THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_INVALID_MARKER';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Property_deletion_guard" BEFORE INSERT OR UPDATE OR DELETE ON "Property" FOR EACH ROW EXECUTE FUNCTION property_deletion_root_guard();

CREATE FUNCTION property_deletion_child_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE old_parent TEXT; new_parent TEXT; parent_row RECORD; listing_row RECORD;
BEGIN
  IF TG_TABLE_NAME='PropertyPrice' THEN
    -- Lock listings so moving a price/listing cannot bypass the parent guard.
    FOR listing_row IN SELECT id,"propertyId" FROM "PropertyListing"
      WHERE id IN (CASE WHEN TG_OP<>'INSERT' THEN OLD."listingId" END, CASE WHEN TG_OP<>'DELETE' THEN NEW."listingId" END)
      ORDER BY id FOR SHARE LOOP
      IF TG_OP<>'INSERT' AND listing_row.id=OLD."listingId" THEN old_parent:=listing_row."propertyId"; END IF;
      IF TG_OP<>'DELETE' AND listing_row.id=NEW."listingId" THEN new_parent:=listing_row."propertyId"; END IF;
    END LOOP;
  ELSE
    IF TG_OP<>'INSERT' THEN old_parent:=OLD."propertyId"; END IF;
    IF TG_OP<>'DELETE' THEN new_parent:=NEW."propertyId"; END IF;
  END IF;
  FOR parent_row IN SELECT id,"tenantId","pendingDeletionOperationId" FROM "Property"
    WHERE id IN (old_parent,new_parent) ORDER BY id FOR UPDATE LOOP
    IF parent_row."pendingDeletionOperationId" IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_LOCKED';
    END IF;
    IF TG_OP<>'DELETE' AND parent_row.id=new_parent AND NEW."tenantId"<>parent_row."tenantId" THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_TENANT_MISMATCH';
    END IF;
  END LOOP;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyListing_deletion_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyListing" FOR EACH ROW EXECUTE FUNCTION property_deletion_child_guard();
CREATE TRIGGER "PropertyPrice_deletion_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyPrice" FOR EACH ROW EXECUTE FUNCTION property_deletion_child_guard();
CREATE TRIGGER "PropertyImage_deletion_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyImage" FOR EACH ROW EXECUTE FUNCTION property_deletion_child_guard();
CREATE TRIGGER "PropertyFeatureAssignment_deletion_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyFeatureAssignment" FOR EACH ROW EXECUTE FUNCTION property_deletion_child_guard();
CREATE TRIGGER "PropertyAgentAccess_deletion_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyAgentAccess" FOR EACH ROW EXECUTE FUNCTION property_deletion_child_guard();

COMMIT;
