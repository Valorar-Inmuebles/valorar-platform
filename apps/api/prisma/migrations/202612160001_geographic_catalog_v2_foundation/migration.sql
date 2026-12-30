-- CreateEnum
CREATE TYPE "DepartmentKind" AS ENUM ('PARTIDO', 'DEPARTMENT', 'COMMUNE', 'OTHER');

-- CreateEnum
CREATE TYPE "GeoCorrespondenceStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "GeoCorrespondenceRelation" AS ENUM ('IDENTITY', 'BROADER', 'NARROWER', 'OVERLAPS', 'RELATED');

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "subNeighborhoodId" TEXT;

-- AlterTable
ALTER TABLE "Locality" ADD COLUMN     "departmentId" TEXT;

-- AlterTable
ALTER TABLE "Development" ADD COLUMN     "subNeighborhoodId" TEXT;

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "provinceId" TEXT NOT NULL,
    "kind" "DepartmentKind" NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "search" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubNeighborhood" (
    "id" TEXT NOT NULL,
    "neighborhoodId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "search" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubNeighborhood_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeoExternalRecord" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "objectType" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "datasetVersion" TEXT NOT NULL,
    "originalName" TEXT,
    "originalClass" TEXT,
    "externalParentId" TEXT,
    "sourceReference" TEXT,
    "license" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeoExternalRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeoCorrespondence" (
    "id" TEXT NOT NULL,
    "externalRecordId" TEXT NOT NULL,
    "countryId" TEXT,
    "provinceId" TEXT,
    "departmentId" TEXT,
    "localityId" TEXT,
    "neighborhoodId" TEXT,
    "subNeighborhoodId" TEXT,
    "relation" "GeoCorrespondenceRelation" NOT NULL,
    "status" "GeoCorrespondenceStatus" NOT NULL DEFAULT 'PENDING',
    "method" TEXT,
    "evidence" JSONB,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GeoCorrespondence_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GeoCorrespondence_one_target_check" CHECK (
        num_nonnulls("countryId", "provinceId", "departmentId", "localityId", "neighborhoodId", "subNeighborhoodId") = 1
    ),
    CONSTRAINT "GeoCorrespondence_review_check" CHECK (
        "status" = 'PENDING' OR (
            "method" IS NOT NULL AND length(btrim("method")) > 0
            AND "evidence" IS NOT NULL AND jsonb_typeof("evidence") = 'object' AND "evidence" <> '{}'::jsonb
            AND "reviewedById" IS NOT NULL AND "reviewedAt" IS NOT NULL
        )
    )
);

-- CreateIndex
CREATE INDEX "Department_provinceId_search_idx" ON "Department"("provinceId", "search");

-- CreateIndex
CREATE UNIQUE INDEX "Department_id_provinceId_key" ON "Department"("id", "provinceId");

-- CreateIndex
CREATE UNIQUE INDEX "Department_provinceId_slug_key" ON "Department"("provinceId", "slug");

-- CreateIndex
CREATE INDEX "SubNeighborhood_neighborhoodId_search_idx" ON "SubNeighborhood"("neighborhoodId", "search");

-- CreateIndex
CREATE UNIQUE INDEX "SubNeighborhood_neighborhoodId_slug_key" ON "SubNeighborhood"("neighborhoodId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "GeoExternalRecord_source_objectType_externalId_datasetVersi_key" ON "GeoExternalRecord"("source", "objectType", "externalId", "datasetVersion");

-- CreateIndex
CREATE INDEX "GeoCorrespondence_externalRecordId_status_idx" ON "GeoCorrespondence"("externalRecordId", "status");

-- CreateIndex
CREATE INDEX "GeoCorrespondence_countryId_idx" ON "GeoCorrespondence"("countryId");

-- CreateIndex
CREATE INDEX "GeoCorrespondence_provinceId_idx" ON "GeoCorrespondence"("provinceId");

-- CreateIndex
CREATE INDEX "GeoCorrespondence_departmentId_idx" ON "GeoCorrespondence"("departmentId");

-- CreateIndex
CREATE INDEX "GeoCorrespondence_localityId_idx" ON "GeoCorrespondence"("localityId");

-- CreateIndex
CREATE INDEX "GeoCorrespondence_neighborhoodId_idx" ON "GeoCorrespondence"("neighborhoodId");

-- CreateIndex
CREATE INDEX "GeoCorrespondence_subNeighborhoodId_idx" ON "GeoCorrespondence"("subNeighborhoodId");

-- CreateIndex
CREATE INDEX "GeoCorrespondence_reviewedById_idx" ON "GeoCorrespondence"("reviewedById");

-- D01/D03: one verified identity per external record, while pending/rejected
-- candidates and broader/narrower/overlapping correspondences remain possible.
CREATE UNIQUE INDEX "GeoCorrespondence_verified_identity_key" ON "GeoCorrespondence"("externalRecordId")
    WHERE "status" = 'VERIFIED' AND "relation" = 'IDENTITY';

-- CreateIndex
CREATE INDEX "Property_subNeighborhoodId_idx" ON "Property"("subNeighborhoodId");

-- CreateIndex
CREATE INDEX "Locality_departmentId_provinceId_idx" ON "Locality"("departmentId", "provinceId");

-- CreateIndex
CREATE INDEX "Development_subNeighborhoodId_idx" ON "Development"("subNeighborhoodId");

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_subNeighborhoodId_fkey" FOREIGN KEY ("subNeighborhoodId") REFERENCES "SubNeighborhood"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_provinceId_fkey" FOREIGN KEY ("provinceId") REFERENCES "Province"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Locality" ADD CONSTRAINT "Locality_departmentId_provinceId_fkey" FOREIGN KEY ("departmentId", "provinceId") REFERENCES "Department"("id", "provinceId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SubNeighborhood" ADD CONSTRAINT "SubNeighborhood_neighborhoodId_fkey" FOREIGN KEY ("neighborhoodId") REFERENCES "Neighborhood"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeoCorrespondence" ADD CONSTRAINT "GeoCorrespondence_externalRecordId_fkey" FOREIGN KEY ("externalRecordId") REFERENCES "GeoExternalRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeoCorrespondence" ADD CONSTRAINT "GeoCorrespondence_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeoCorrespondence" ADD CONSTRAINT "GeoCorrespondence_provinceId_fkey" FOREIGN KEY ("provinceId") REFERENCES "Province"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeoCorrespondence" ADD CONSTRAINT "GeoCorrespondence_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeoCorrespondence" ADD CONSTRAINT "GeoCorrespondence_localityId_fkey" FOREIGN KEY ("localityId") REFERENCES "Locality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeoCorrespondence" ADD CONSTRAINT "GeoCorrespondence_neighborhoodId_fkey" FOREIGN KEY ("neighborhoodId") REFERENCES "Neighborhood"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeoCorrespondence" ADD CONSTRAINT "GeoCorrespondence_subNeighborhoodId_fkey" FOREIGN KEY ("subNeighborhoodId") REFERENCES "SubNeighborhood"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeoCorrespondence" ADD CONSTRAINT "GeoCorrespondence_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Development" ADD CONSTRAINT "Development_subNeighborhoodId_fkey" FOREIGN KEY ("subNeighborhoodId") REFERENCES "SubNeighborhood"("id") ON DELETE SET NULL ON UPDATE CASCADE;
