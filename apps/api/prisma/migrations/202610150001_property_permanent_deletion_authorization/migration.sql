ALTER TABLE "TenantSetting"
ADD COLUMN "propertyPermanentDeleteEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "propertyPermanentDeleteVersion" INTEGER NOT NULL DEFAULT 0,
ADD CONSTRAINT "TenantSetting_permanent_delete_version_check"
CHECK ("propertyPermanentDeleteVersion" >= 0);

CREATE TABLE "PropertyDeletionCapabilityEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "previousEnabled" BOOLEAN NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PropertyDeletionCapabilityEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PropertyDeletionCapabilityEvent_version_check" CHECK ("version" > 0),
    CONSTRAINT "PropertyDeletionCapabilityEvent_change_check" CHECK ("previousEnabled" <> "enabled"),
    CONSTRAINT "PropertyDeletionCapabilityEvent_tenantId_fkey" FOREIGN KEY ("tenantId")
        REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PropertyDeletionCapabilityEvent_tenantId_version_key"
ON "PropertyDeletionCapabilityEvent"("tenantId", "version");
