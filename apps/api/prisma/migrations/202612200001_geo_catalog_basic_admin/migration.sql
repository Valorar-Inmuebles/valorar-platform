-- Additive lifecycle for the two editable levels without an existing status column.
-- Defaults preserve all current V1/V2 rows and the 48 CABA barrios / 10 zones.
ALTER TABLE "Locality" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Neighborhood" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

-- Minimal actor journal, global catalog (no tenantId); no updates to existing rows.
CREATE TABLE "GeoCatalogOperation" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GeoCatalogOperation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GeoCatalogOperation_entityType_entityId_createdAt_idx" ON "GeoCatalogOperation"("entityType", "entityId", "createdAt");
ALTER TABLE "GeoCatalogOperation" ADD CONSTRAINT "GeoCatalogOperation_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
