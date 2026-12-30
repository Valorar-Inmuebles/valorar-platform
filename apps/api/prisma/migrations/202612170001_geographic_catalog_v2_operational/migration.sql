-- V1 rows remain historical and unavailable to V2 selectors until specifically reviewed.
CREATE TYPE "LocalityCatalogStatus" AS ENUM ('LEGACY_PENDING', 'V2_SELECTABLE');
ALTER TABLE "Locality" ADD COLUMN "catalogStatus" "LocalityCatalogStatus" NOT NULL DEFAULT 'LEGACY_PENDING';
-- Existing localities remain visible to V1; new official inserts opt out explicitly.
ALTER TABLE "Locality" ADD COLUMN "legacyVisible" BOOLEAN NOT NULL DEFAULT true;

-- D02: official homonyms may exist in different accredited departments.
-- Published slugs remain unique across a province, including unassigned legacy rows.
DROP INDEX "Locality_provinceId_name_key";
CREATE UNIQUE INDEX "Locality_provinceId_departmentId_name_key" ON "Locality"("provinceId", "departmentId", "name");
CREATE UNIQUE INDEX "Locality_unassigned_province_name_key" ON "Locality"("provinceId", "name") WHERE "departmentId" IS NULL;
CREATE UNIQUE INDEX "Locality_v2_department_search_key" ON "Locality"("departmentId", "search") WHERE "catalogStatus" = 'V2_SELECTABLE';
CREATE INDEX "Locality_departmentId_catalogStatus_name_idx" ON "Locality"("departmentId", "catalogStatus", "name");

-- A selectable locality must have a validated administrative parent.  New official
-- rows also require a source record and pending provenance, enforced by the importer.
ALTER TABLE "Locality" ADD CONSTRAINT "Locality_selectable_parent_check"
  CHECK ("catalogStatus" <> 'V2_SELECTABLE' OR "departmentId" IS NOT NULL);
