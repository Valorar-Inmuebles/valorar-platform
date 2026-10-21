BEGIN;

-- Counting references under a row lock is not enough at REPEATABLE READ when
-- a consumer uses an older snapshot. Bind exclusive acquisition to one image PK.
-- The controlled uploader already uses intent.id as image.id. No data rewrite.
CREATE FUNCTION property_image_exclusive_identity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "StorageUploadIntent"
    WHERE "storageKey"=NEW."storageKey" AND exclusive AND origin='CONTROLLED_UPLOAD' AND id<>NEW.id) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='PROPERTY_STORAGE_EXCLUSIVE';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "PropertyImage_ownership_identity_guard" BEFORE INSERT OR UPDATE ON "PropertyImage"
  FOR EACH ROW EXECUTE FUNCTION property_image_exclusive_identity_guard();

COMMIT;
