-- G2 structural expansion only. No seed/backfill or API rule activation.
-- HOTEL and BUSINESS_TRANSFER are intentionally deferred: Prisma enum expansion
-- would immediately widen existing DTO @IsEnum validation without the API gate.
-- The historical 12 PropertyType values and four feature categories are preserved.

-- CreateEnum
CREATE TYPE "PropertyFeatureRuleState" AS ENUM ('LEGACY', 'ENFORCED');

-- CreateEnum
CREATE TYPE "PropertyFeatureSelectionMode" AS ENUM ('SINGLE', 'MULTIPLE');

-- CreateEnum
CREATE TYPE "PropertyFeatureContext" AS ENUM ('PROPERTY', 'BUILDING', 'DEVELOPMENT', 'DEVELOPMENT_TYPOLOGY');

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "subtypeId" TEXT;

-- AlterTable
ALTER TABLE "PropertyFeature" ADD COLUMN     "groupId" TEXT,
ADD COLUMN     "isFilterable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "optionSetId" TEXT,
ADD COLUMN     "ruleState" "PropertyFeatureRuleState" NOT NULL DEFAULT 'LEGACY';

-- CreateTable
CREATE TABLE "PropertyTypeCatalog" (
    "code" "PropertyType" NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyTypeCatalog_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "PropertySubtype" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertySubtype_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertySubtypeType" (
    "subtypeId" TEXT NOT NULL,
    "propertyType" "PropertyType" NOT NULL,

    CONSTRAINT "PropertySubtypeType_pkey" PRIMARY KEY ("subtypeId","propertyType")
);

-- CreateTable
CREATE TABLE "PropertyFeatureGroup" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyFeatureGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyFeatureOptionSet" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "selectionMode" "PropertyFeatureSelectionMode" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyFeatureOptionSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyFeatureSynonym" (
    "id" TEXT NOT NULL,
    "featureId" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "normalizedTerm" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyFeatureSynonym_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyFeatureApplicability" (
    "id" TEXT NOT NULL,
    "featureId" TEXT NOT NULL,
    "context" "PropertyFeatureContext" NOT NULL,
    "propertyType" "PropertyType",
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyFeatureApplicability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyCatalogChange" (
    "id" TEXT NOT NULL,
    "entityKind" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyCatalogChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PropertyTypeCatalog_isActive_sortOrder_idx" ON "PropertyTypeCatalog"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "PropertySubtype_code_key" ON "PropertySubtype"("code");

-- CreateIndex
CREATE INDEX "PropertySubtype_isActive_sortOrder_id_idx" ON "PropertySubtype"("isActive", "sortOrder", "id");

-- CreateIndex
CREATE INDEX "PropertySubtypeType_propertyType_subtypeId_idx" ON "PropertySubtypeType"("propertyType", "subtypeId");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyFeatureGroup_code_key" ON "PropertyFeatureGroup"("code");

-- CreateIndex
CREATE INDEX "PropertyFeatureGroup_isActive_sortOrder_id_idx" ON "PropertyFeatureGroup"("isActive", "sortOrder", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyFeatureOptionSet_code_key" ON "PropertyFeatureOptionSet"("code");

-- CreateIndex
CREATE INDEX "PropertyFeatureOptionSet_groupId_isActive_code_idx" ON "PropertyFeatureOptionSet"("groupId", "isActive", "code");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyFeatureOptionSet_groupId_id_key" ON "PropertyFeatureOptionSet"("groupId", "id");

-- CreateIndex
CREATE INDEX "PropertyFeatureSynonym_normalizedTerm_featureId_idx" ON "PropertyFeatureSynonym"("normalizedTerm", "featureId");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyFeatureSynonym_featureId_normalizedTerm_key" ON "PropertyFeatureSynonym"("featureId", "normalizedTerm");

-- CreateIndex
CREATE INDEX "PropertyFeatureApplicability_context_propertyType_isActive__idx" ON "PropertyFeatureApplicability"("context", "propertyType", "isActive", "featureId");

-- CreateIndex
CREATE INDEX "PropertyFeatureApplicability_featureId_context_idx" ON "PropertyFeatureApplicability"("featureId", "context");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyFeatureApplicability_featureId_context_propertyType_key" ON "PropertyFeatureApplicability"("featureId", "context", "propertyType");

-- CreateIndex
CREATE INDEX "PropertyCatalogChange_entityKind_entityId_createdAt_idx" ON "PropertyCatalogChange"("entityKind", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "PropertyCatalogChange_actorUserId_createdAt_idx" ON "PropertyCatalogChange"("actorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "Property_tenantId_propertyType_subtypeId_idx" ON "Property"("tenantId", "propertyType", "subtypeId");

-- CreateIndex
CREATE INDEX "PropertyFeature_groupId_isActive_sortOrder_id_idx" ON "PropertyFeature"("groupId", "isActive", "sortOrder", "id");

-- CreateIndex
CREATE INDEX "PropertyFeature_optionSetId_sortOrder_id_idx" ON "PropertyFeature"("optionSetId", "sortOrder", "id");

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_subtypeId_fkey" FOREIGN KEY ("subtypeId") REFERENCES "PropertySubtype"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertySubtypeType" ADD CONSTRAINT "PropertySubtypeType_subtypeId_fkey" FOREIGN KEY ("subtypeId") REFERENCES "PropertySubtype"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyFeatureOptionSet" ADD CONSTRAINT "PropertyFeatureOptionSet_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PropertyFeatureGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyFeature" ADD CONSTRAINT "PropertyFeature_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PropertyFeatureGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyFeature" ADD CONSTRAINT "PropertyFeature_groupId_optionSetId_fkey" FOREIGN KEY ("groupId", "optionSetId") REFERENCES "PropertyFeatureOptionSet"("groupId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyFeatureSynonym" ADD CONSTRAINT "PropertyFeatureSynonym_featureId_fkey" FOREIGN KEY ("featureId") REFERENCES "PropertyFeature"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyFeatureApplicability" ADD CONSTRAINT "PropertyFeatureApplicability_featureId_fkey" FOREIGN KEY ("featureId") REFERENCES "PropertyFeature"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyCatalogChange" ADD CONSTRAINT "PropertyCatalogChange_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prisma's compound UNIQUE permits repeated NULL propertyType values in PostgreSQL.
-- One generic context rule per feature is required independently of typed rules.
CREATE UNIQUE INDEX "PropertyFeatureApplicability_featureId_context_generic_key"
    ON "PropertyFeatureApplicability"("featureId", "context") WHERE "propertyType" IS NULL;

-- A typed rule belongs to PROPERTY only; future BUILDING rules remain generic
-- until the tenant-scoped Building entity receives its own authorization gate.
ALTER TABLE "PropertyFeatureApplicability"
    ADD CONSTRAINT "PropertyFeatureApplicability_context_type_check"
    CHECK (("context" = 'PROPERTY' AND "propertyType" IS NOT NULL)
        OR ("context" <> 'PROPERTY' AND "propertyType" IS NULL));

-- In a nullable compound FK, a NULL component bypasses the match.
ALTER TABLE "PropertyFeature"
    ADD CONSTRAINT "PropertyFeature_optionSet_requires_group_check"
    CHECK ("optionSetId" IS NULL OR "groupId" IS NOT NULL);
