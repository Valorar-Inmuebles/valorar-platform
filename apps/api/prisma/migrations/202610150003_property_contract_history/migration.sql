BEGIN;

ALTER TYPE "PropertyDeletionError" ADD VALUE IF NOT EXISTS 'HISTORICAL_CONTRACTS';
ALTER TYPE "PropertyDeletionError" ADD VALUE IF NOT EXISTS 'HISTORY_UNVERIFIED';

-- Existing rows have unknown history. Only newly inserted properties can be
-- certified from their creation onward.
ALTER TABLE "Property" ADD COLUMN "contractHistoryTrackedSince" TIMESTAMP(3);
CREATE UNIQUE INDEX "Property_tenantId_id_key" ON "Property"("tenantId", "id");

CREATE TABLE "PropertyRentalContractAssociation" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL,
  "propertyId" TEXT NOT NULL,
  "contractId" TEXT NOT NULL,
  "contractTenantId" TEXT NOT NULL,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PropertyRentalContractAssociation_property_fkey"
    FOREIGN KEY ("tenantId", "propertyId") REFERENCES "Property"("tenantId", "id")
    ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "PropertyRentalContractAssociation_identity_key"
  ON "PropertyRentalContractAssociation"("tenantId", "propertyId", "contractId");
CREATE INDEX "PropertyRentalContractAssociation_contract_idx"
  ON "PropertyRentalContractAssociation"("contractId");

CREATE FUNCTION property_contract_history_coverage_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW."contractHistoryTrackedSince" := CURRENT_TIMESTAMP;
  ELSIF NEW."contractHistoryTrackedSince" IS DISTINCT FROM OLD."contractHistoryTrackedSince" THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_CONTRACT_HISTORY_IMMUTABLE';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Property_contract_history_coverage_guard"
  BEFORE INSERT OR UPDATE ON "Property" FOR EACH ROW
  EXECUTE FUNCTION property_contract_history_coverage_guard();

CREATE FUNCTION property_contract_association_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_CONTRACT_ASSOCIATION_IMMUTABLE';
END $$;
CREATE TRIGGER "Property_contract_association_immutable"
  BEFORE UPDATE OR DELETE ON "PropertyRentalContractAssociation" FOR EACH ROW
  EXECUTE FUNCTION property_contract_association_immutable();

-- Capture known current associations, including legacy cross-tenant anomalies.
-- contractTenantId records the anomaly; tenantId always scopes the property.
INSERT INTO "PropertyRentalContractAssociation"
  ("id", "tenantId", "propertyId", "contractId", "contractTenantId")
SELECT md5(p."tenantId" || ':' || p."id" || ':' || c."id"),
       p."tenantId", p."id", c."id", c."tenantId"
FROM "RentalContract" c JOIN "Property" p ON p."id" = c."propertyId";

CREATE FUNCTION rental_contract_property_history_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE parent_row RECORD;
BEGIN
  IF NEW."propertyId" IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW."propertyId" IS NOT DISTINCT FROM OLD."propertyId"
       AND NEW."tenantId" IS NOT DISTINCT FROM OLD."tenantId" THEN
      RETURN NEW;
    END IF;
  END IF;
  SELECT "tenantId", "pendingDeletionOperationId" INTO parent_row
  FROM "Property" WHERE "id" = NEW."propertyId" FOR UPDATE;
  IF NOT FOUND OR parent_row."tenantId" IS DISTINCT FROM NEW."tenantId" THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='RENTAL_CONTRACT_PROPERTY_TENANT_MISMATCH';
  END IF;
  IF parent_row."pendingDeletionOperationId" IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_LOCKED';
  END IF;
  INSERT INTO "PropertyRentalContractAssociation"
    ("id", "tenantId", "propertyId", "contractId", "contractTenantId")
  VALUES (md5(NEW."tenantId" || ':' || NEW."propertyId" || ':' || NEW."id"),
          NEW."tenantId", NEW."propertyId", NEW."id", NEW."tenantId")
  ON CONFLICT ("tenantId", "propertyId", "contractId") DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER "RentalContract_property_history_guard"
  BEFORE INSERT OR UPDATE OF "propertyId", "tenantId" ON "RentalContract"
  FOR EACH ROW EXECUTE FUNCTION rental_contract_property_history_guard();

COMMIT;
