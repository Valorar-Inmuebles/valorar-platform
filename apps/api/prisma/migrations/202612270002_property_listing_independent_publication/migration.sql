-- G2-COM-01: existing status and timestamps remain unchanged.
-- Snapshot exactly the old effective visibility before changing any read path.
BEGIN;
ALTER TYPE "PropertyListingStatus" ADD VALUE IF NOT EXISTS 'SUSPENDED';
ALTER TABLE "PropertyListing"
  ADD COLUMN "publicationEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "publicationDecidedAt" TIMESTAMP(3);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "PropertyListing" l LEFT JOIN "Property" p ON p.id = l."propertyId"
    WHERE p.id IS NULL OR p."tenantId" IS DISTINCT FROM l."tenantId") THEN
    RAISE EXCEPTION 'G2-COM-01 orphan or cross-tenant listing';
  END IF;
END $$;

UPDATE "PropertyListing" l
SET "publicationEnabled" = true
FROM "Property" p
WHERE p.id = l."propertyId" AND p."tenantId" = l."tenantId"
  AND p."isActive" = true
  AND EXISTS (SELECT 1 FROM "PropertyImage" i WHERE i."propertyId" = p.id
    AND i."tenantId" = p."tenantId" AND i."isCover" = true)
  AND (l.status IN ('RESERVED', 'CLOSED')
    OR (l.status = 'ACTIVE' AND EXISTS (SELECT 1 FROM "PropertyPrice" pr
      WHERE pr."listingId" = l.id AND pr."tenantId" = l."tenantId" AND pr."isPrimary" = true)));

-- Guard against drift or an incorrect snapshot while still inside the transaction.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "PropertyListing" l JOIN "Property" p ON p.id = l."propertyId"
    AND p."tenantId" = l."tenantId"
    WHERE l."publicationEnabled" IS DISTINCT FROM
      (p."isActive" AND EXISTS (SELECT 1 FROM "PropertyImage" i
         WHERE i."propertyId" = p.id AND i."tenantId" = p."tenantId" AND i."isCover")
       AND (l.status IN ('RESERVED', 'CLOSED') OR (l.status = 'ACTIVE' AND EXISTS
         (SELECT 1 FROM "PropertyPrice" pr WHERE pr."listingId" = l.id
           AND pr."tenantId" = l."tenantId" AND pr."isPrimary"))))) THEN
    RAISE EXCEPTION 'G2-COM-01 visibility snapshot mismatch';
  END IF;
END $$;
COMMIT;
