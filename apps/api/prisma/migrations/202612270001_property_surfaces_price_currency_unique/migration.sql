-- Atomic application; hold price writers until the duplicate check and unique index agree.
BEGIN;
LOCK TABLE "PropertyPrice" IN SHARE ROW EXCLUSIVE MODE;
-- Preflight: abort without changing rows if another writer introduced duplicate currencies.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "PropertyPrice"
    GROUP BY "listingId", "currency" HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'PropertyPrice contains duplicate listing/currency pairs; resolve outside this migration';
  END IF;
END $$;

-- Decimal widening is lossless for every previously representable totalArea.
ALTER TABLE "Property" ALTER COLUMN "totalArea" TYPE DECIMAL(14,2);
ALTER TABLE "Property" ADD COLUMN "semiCoveredArea" DECIMAL(10,2),
  ADD COLUMN "propertyPlantCount" INTEGER;
CREATE TYPE "PropertyAreaUnit" AS ENUM ('M2', 'HA');
ALTER TABLE "Property" ADD COLUMN "totalAreaUnit" "PropertyAreaUnit";
ALTER TABLE "Property" ADD CONSTRAINT "Property_semiCoveredArea_range_check"
  CHECK ("semiCoveredArea" IS NULL OR ("semiCoveredArea" >= 0 AND "semiCoveredArea" <= 99999999.99));
ALTER TABLE "Property" ADD CONSTRAINT "Property_propertyPlantCount_range_check"
  CHECK ("propertyPlantCount" IS NULL OR "propertyPlantCount" BETWEEN 1 AND 999);

CREATE UNIQUE INDEX "PropertyPrice_listingId_currency_key" ON "PropertyPrice"("listingId", "currency");
COMMIT;
