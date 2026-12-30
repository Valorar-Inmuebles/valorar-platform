-- G2-DEV-01. Snapshot only the previously effective public set. No publication decision is inferred for drafts.
BEGIN;
ALTER TABLE "Development"
  ADD COLUMN "publicationEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "publicationDecidedAt" TIMESTAMP(3);

UPDATE "Development" d SET "publicationEnabled" = true
WHERE d."isActive" = true
  AND d.title <> '' AND d."shortDescription" <> '' AND d.description <> ''
  AND EXISTS (SELECT 1 FROM "DevelopmentImage" i
    WHERE i."developmentId" = d.id AND i."tenantId" = d."tenantId" AND i."isCover" = true);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "Development" d WHERE d."publicationEnabled" IS DISTINCT FROM
    (d."isActive" AND d.title <> '' AND d."shortDescription" <> '' AND d.description <> ''
      AND EXISTS (SELECT 1 FROM "DevelopmentImage" i
        WHERE i."developmentId" = d.id AND i."tenantId" = d."tenantId" AND i."isCover" = true))) THEN
    RAISE EXCEPTION 'G2-DEV-01 development visibility snapshot mismatch';
  END IF;
END $$;

CREATE UNIQUE INDEX "Development_tenantId_id_key" ON "Development"("tenantId", "id");

CREATE TABLE "DevelopmentPublicationEvent" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "developmentId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "previousEnabled" BOOLEAN NOT NULL,
  "enabled" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DevelopmentPublicationEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DevelopmentPublicationEvent_changed_check" CHECK ("previousEnabled" <> "enabled")
);
CREATE INDEX "DevelopmentPublicationEvent_tenantId_developmentId_createdAt_idx"
  ON "DevelopmentPublicationEvent"("tenantId", "developmentId", "createdAt");
ALTER TABLE "DevelopmentPublicationEvent" ADD CONSTRAINT "DevelopmentPublicationEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DevelopmentPublicationEvent" ADD CONSTRAINT "DevelopmentPublicationEvent_tenantId_developmentId_fkey"
  FOREIGN KEY ("tenantId", "developmentId") REFERENCES "Development"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;
