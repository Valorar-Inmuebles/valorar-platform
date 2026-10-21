BEGIN;

ALTER TYPE "PropertyDeletionError" ADD VALUE IF NOT EXISTS 'OWNERSHIP_UNVERIFIED';

CREATE TABLE "PropertyStorageCoverage" (
  "propertyId" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "observedSince" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PropertyStorageCoverage_tenantId_idx" ON "PropertyStorageCoverage"("tenantId");
CREATE TABLE "StorageUploadIntent" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "propertyId" TEXT NOT NULL,
  "backendId" TEXT NOT NULL,
  "namespace" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "publicUrl" TEXT NOT NULL,
  "origin" TEXT NOT NULL CHECK (origin IN ('CONTROLLED_UPLOAD','SIGNED_PUT')),
  "state" TEXT NOT NULL DEFAULT 'ISSUED' CHECK (state IN ('ISSUED','UPLOADING','SETTLED')),
  "exclusive" BOOLEAN NOT NULL DEFAULT true,
  "requestKeyHash" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "contentDigest" TEXT,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER,
  "receiptDigest" TEXT,
  "generation" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "settledAt" TIMESTAMP(3),
  CONSTRAINT "StorageUploadIntent_settlement_check" CHECK (
    (state <> 'SETTLED' AND "receiptDigest" IS NULL AND generation IS NULL AND "settledAt" IS NULL)
    OR (state='SETTLED' AND origin='CONTROLLED_UPLOAD' AND "receiptDigest" IS NOT NULL
      AND "receiptDigest" ~ '^[a-f0-9]{64}$' AND "contentDigest" IS NOT NULL
      AND "contentDigest" ~ '^[a-f0-9]{64}$' AND generation IS NOT NULL AND length(generation)>0 AND "settledAt" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "StorageUploadIntent_storageKey_key" ON "StorageUploadIntent"("storageKey");
CREATE UNIQUE INDEX "StorageUploadIntent_backendId_storageKey_key" ON "StorageUploadIntent"("backendId","storageKey");
CREATE UNIQUE INDEX "StorageUploadIntent_tenantId_requestKeyHash_key" ON "StorageUploadIntent"("tenantId","requestKeyHash");
CREATE INDEX "StorageUploadIntent_tenantId_propertyId_idx" ON "StorageUploadIntent"("tenantId","propertyId");
CREATE TABLE "PropertyImageProvenance" (
  "imageId" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "propertyId" TEXT NOT NULL,
  "classification" TEXT NOT NULL CHECK (classification IN ('EXTERNAL_REFERENCE','STATIC_DEMO')),
  "locatorDigest" TEXT NOT NULL CHECK ("locatorDigest" ~ '^[a-f0-9]{64}$'),
  "sourceRef" TEXT NOT NULL CHECK (length("sourceRef") BETWEEN 1 AND 256),
  "evidenceDigest" TEXT NOT NULL CHECK ("evidenceDigest" ~ '^[a-f0-9]{64}$'),
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PropertyImageProvenance_tenantId_propertyId_idx" ON "PropertyImageProvenance"("tenantId","propertyId");

ALTER TABLE "PropertyDeletionResource" ADD COLUMN "resourceKey" TEXT,
  ADD COLUMN "allowedAction" TEXT, ADD COLUMN "evidence" JSONB,
  ADD COLUMN "imageIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE UNIQUE INDEX "PropertyDeletionResource_operationId_resourceKey_key" ON "PropertyDeletionResource"("operationId","resourceKey");

CREATE FUNCTION property_storage_coverage_capture() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "PropertyStorageCoverage" ("propertyId","tenantId") VALUES (NEW.id,NEW."tenantId");
  RETURN NEW;
END $$;
CREATE TRIGGER "Property_storage_coverage" AFTER INSERT ON "Property" FOR EACH ROW EXECUTE FUNCTION property_storage_coverage_capture();

CREATE FUNCTION property_storage_evidence_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE root RECORD;
BEGIN
  IF TG_OP<>'INSERT' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_EVIDENCE_IMMUTABLE';
  END IF;
  SELECT "tenantId","pendingDeletionOperationId" INTO root FROM "Property" WHERE id=NEW."propertyId" FOR UPDATE;
  IF NOT FOUND OR root."tenantId"<>NEW."tenantId" THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_CONTEXT';
  END IF;
  IF root."pendingDeletionOperationId" IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_LOCKED';
  END IF;
  IF TG_TABLE_NAME='PropertyImageProvenance' THEN
    IF NOT EXISTS (SELECT 1 FROM "PropertyImage" WHERE id=NEW."imageId" AND "tenantId"=NEW."tenantId" AND "propertyId"=NEW."propertyId") THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_CONTEXT';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyStorageCoverage_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyStorageCoverage" FOR EACH ROW EXECUTE FUNCTION property_storage_evidence_guard();
CREATE TRIGGER "PropertyImageProvenance_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyImageProvenance" FOR EACH ROW EXECUTE FUNCTION property_storage_evidence_guard();

CREATE FUNCTION property_upload_intent_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE root RECORD;
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_EVIDENCE_IMMUTABLE'; END IF;
  SELECT "tenantId","pendingDeletionOperationId" INTO root FROM "Property" WHERE id=NEW."propertyId" FOR UPDATE;
  IF NOT FOUND OR root."tenantId"<>NEW."tenantId" THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_CONTEXT'; END IF;
  IF root."pendingDeletionOperationId" IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_DELETION_LOCKED'; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.state<>'ISSUED' OR (NEW.origin='CONTROLLED_UPLOAD' AND NEW."storageKey" NOT LIKE 'owned-v1/' || NEW.id || '.%')
      OR (NEW.origin='SIGNED_PUT' AND NEW."storageKey" LIKE 'owned-v1/%') THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_UPLOAD_INVALID_INTENT';
    END IF;
  ELSE
    IF (to_jsonb(NEW)-'state'-'receiptDigest'-'generation'-'settledAt') IS DISTINCT FROM
       (to_jsonb(OLD)-'state'-'receiptDigest'-'generation'-'settledAt')
       OR OLD.origin<>'CONTROLLED_UPLOAD' OR NOT ((OLD.state='ISSUED' AND NEW.state='UPLOADING') OR (OLD.state='UPLOADING' AND NEW.state='SETTLED')) THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_EVIDENCE_IMMUTABLE';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "StorageUploadIntent_guard" BEFORE INSERT OR UPDATE OR DELETE ON "StorageUploadIntent" FOR EACH ROW EXECUTE FUNCTION property_upload_intent_guard();

-- Decode ASCII percent escapes for namespace detection (including nested escapes).
CREATE FUNCTION storage_reference_normalize(value TEXT) RETURNS TEXT LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE token TEXT; decoded TEXT;
BEGIN
  IF value IS NULL THEN RETURN ''; END IF;
  LOOP
    token:=substring(value FROM '%[0-9a-fA-F]{2}');
    EXIT WHEN token IS NULL;
    decoded:=CASE WHEN ('x'||substring(token FROM 2))::bit(8)::int=0 THEN '?' ELSE chr(('x'||substring(token FROM 2))::bit(8)::int) END;
    value:=replace(value,token,decoded);
  END LOOP;
  RETURN value;
END $$;

CREATE FUNCTION property_image_ownership_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owned RECORD;
BEGIN
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  IF TG_OP='UPDATE' AND OLD."storageKey" LIKE 'owned-v1/%' AND
    (OLD."storageKey",OLD.url,OLD."tenantId",OLD."propertyId") IS DISTINCT FROM
    (NEW."storageKey",NEW.url,NEW."tenantId",NEW."propertyId") THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_IDENTITY_IMMUTABLE';
  END IF;
  IF storage_reference_normalize(NEW."storageKey") LIKE 'owned-v1/%'
    OR position('owned-v1/' IN storage_reference_normalize(NEW.url))>0 THEN
    SELECT * INTO owned FROM "StorageUploadIntent" WHERE "storageKey"=NEW."storageKey" FOR UPDATE;
    IF NOT FOUND OR owned.state<>'SETTLED' OR owned."tenantId"<>NEW."tenantId" OR owned."propertyId"<>NEW."propertyId"
      OR NEW.url IS DISTINCT FROM owned."publicUrl" THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_CONTEXT';
    END IF;
    IF owned.exclusive AND EXISTS(SELECT 1 FROM "PropertyImage" WHERE "storageKey"=NEW."storageKey" AND id<>NEW.id) THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_EXCLUSIVE';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyImage_ownership_guard" BEFORE INSERT OR UPDATE OR DELETE ON "PropertyImage" FOR EACH ROW EXECUTE FUNCTION property_image_ownership_guard();

CREATE FUNCTION storage_other_consumer_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE value TEXT;
BEGIN
  IF TG_TABLE_NAME='DevelopmentImage' THEN value:=NEW."storageKey"||' '||coalesce(NEW.url,'');
  ELSIF TG_TABLE_NAME='User' THEN value:=NEW."avatarUrl";
  ELSE value:=NEW."logoUrl";
  END IF;
  IF position('owned-v1/' IN storage_reference_normalize(value))>0 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_EXCLUSIVE';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "DevelopmentImage_storage_guard" BEFORE INSERT OR UPDATE OF "storageKey",url ON "DevelopmentImage" FOR EACH ROW EXECUTE FUNCTION storage_other_consumer_guard();
CREATE TRIGGER "User_storage_guard" BEFORE INSERT OR UPDATE OF "avatarUrl" ON "User" FOR EACH ROW EXECUTE FUNCTION storage_other_consumer_guard();
CREATE TRIGGER "TenantSetting_storage_guard" BEFORE INSERT OR UPDATE OF "logoUrl" ON "TenantSetting" FOR EACH ROW EXECUTE FUNCTION storage_other_consumer_guard();

COMMIT;
