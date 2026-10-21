BEGIN;

CREATE TYPE "PropertyContractHistoryOrigin" AS ENUM ('VERIFIED_NEW_IDENTITY', 'IMPORTED', 'HISTORICAL_RECREATION', 'UNKNOWN');
CREATE TABLE "PropertyContractHistoryEvidence" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL,
  "propertyId" TEXT NOT NULL,
  "origin" "PropertyContractHistoryOrigin" NOT NULL DEFAULT 'UNKNOWN',
  "coverageFrom" TIMESTAMP(3),
  "evidenceRef" TEXT,
  "evidenceDigest" TEXT,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PropertyContractHistoryEvidence_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PropertyContractHistoryEvidence_verified_check" CHECK (
    "origin" <> 'VERIFIED_NEW_IDENTITY' OR (
      "coverageFrom" IS NOT NULL AND "evidenceRef" IS NOT NULL AND length("evidenceRef") BETWEEN 1 AND 256
      AND "evidenceDigest" IS NOT NULL AND "evidenceDigest" ~ '^[a-f0-9]{64}$'
    )
  )
);
CREATE UNIQUE INDEX "PropertyContractHistoryEvidence_tenantId_propertyId_key" ON "PropertyContractHistoryEvidence"("tenantId", "propertyId");

-- The 003 timestamp continues to mean observation, NOT complete history coverage.
-- No existing property, contract or historical association is rewritten/certified.
CREATE FUNCTION property_contract_evidence_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE root RECORD;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_HISTORY_EVIDENCE_IMMUTABLE';
  END IF;
  SELECT "tenantId", "contractHistoryTrackedSince", "pendingDeletionOperationId" INTO root
    FROM "Property" WHERE id=NEW."propertyId" FOR UPDATE;
  IF NOT FOUND OR root."tenantId" IS DISTINCT FROM NEW."tenantId" THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_HISTORY_EVIDENCE_CONTEXT';
  END IF;
  IF root."pendingDeletionOperationId" IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_LOCKED';
  END IF;
  IF NEW.origin='VERIFIED_NEW_IDENTITY' THEN
    IF root."contractHistoryTrackedSince" IS NULL OR NEW."coverageFrom" IS DISTINCT FROM root."contractHistoryTrackedSince"
      OR EXISTS (SELECT 1 FROM "MigrationSourceRef" WHERE "entityType"='property' AND "entityId"=NEW."propertyId") THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_HISTORY_EVIDENCE_UNVERIFIED';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyContractHistoryEvidence_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyContractHistoryEvidence"
  FOR EACH ROW EXECUTE FUNCTION property_contract_evidence_guard();

-- Serialize source adoption with evidence issuance, including bulk import writers.
-- This is an origin consistency guard, not the E3B.3 tombstone protocol.
CREATE FUNCTION property_contract_source_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."entityType"='property' THEN
    PERFORM id FROM "Property" WHERE id=NEW."entityId" FOR UPDATE;
    IF EXISTS (SELECT 1 FROM "PropertyContractHistoryEvidence"
      WHERE "propertyId"=NEW."entityId" AND origin='VERIFIED_NEW_IDENTITY') THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_HISTORY_ORIGIN_CONFLICT';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "MigrationSourceRef_property_history_guard" BEFORE INSERT OR UPDATE OF "entityId", "entityType", "tenantId" ON "MigrationSourceRef"
  FOR EACH ROW EXECUTE FUNCTION property_contract_source_guard();

COMMIT;
