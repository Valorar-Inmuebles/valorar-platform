BEGIN;
-- A post-commit resource set is frozen, including INSERT. Serialize with the
-- operation lock used for completion so bulk/SQL cannot add unfinished work to
-- a completed operation. Existing rows/receipts are not changed or backfilled.
CREATE FUNCTION property_recovery_resource_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE operation_row RECORD;
BEGIN
  SELECT "dbDeletedAt",state INTO operation_row FROM "PropertyDeletionOperation"
    WHERE id=NEW."operationId" AND "tenantId"=NEW."tenantId" FOR UPDATE;
  IF NOT FOUND OR operation_row."dbDeletedAt" IS NOT NULL OR operation_row.state<>'PREPARED'
    OR NEW."cleanupState"<>'NOT_STARTED' OR NEW."cleanupEvidence" IS NOT NULL THEN
    RAISE EXCEPTION 'PROPERTY_RECOVERY_RESOURCE_SET_FROZEN';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyDeletionResource_recovery_insert_guard" BEFORE INSERT ON "PropertyDeletionResource"
FOR EACH ROW EXECUTE FUNCTION property_recovery_resource_insert_guard();
COMMIT;
