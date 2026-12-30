-- Read-only BEFORE applying G2. Run against each explicitly identified target,
-- record project/branch/endpoint/database externally and preserve the result.
BEGIN READ ONLY;
SELECT enumlabel AS property_type FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'PropertyType'
ORDER BY e.enumsortorder;
SELECT "slug", "id", "name", "category", "isActive", "sortOrder"
FROM "PropertyFeature" ORDER BY "slug";
SELECT "category", count(*) AS features FROM "PropertyFeature"
GROUP BY "category" ORDER BY "category";
SELECT "featureId", count(*) AS assignments, count(DISTINCT "tenantId") AS tenants,
       count(*) FILTER (WHERE "value" IS NOT NULL) AS populated_values
FROM "PropertyFeatureAssignment" GROUP BY "featureId" ORDER BY "featureId";
SELECT "featureId", count(*) AS assignments, count(DISTINCT "tenantId") AS tenants,
       count(*) FILTER (WHERE "value" IS NOT NULL) AS populated_values
FROM "DevelopmentFeatureAssignment" GROUP BY "featureId" ORDER BY "featureId";
SELECT "featureId", count(*) AS assignments, count(DISTINCT "tenantId") AS tenants,
       count(*) FILTER (WHERE "value" IS NOT NULL) AS populated_values
FROM "DevelopmentTypologyFeatureAssignment" GROUP BY "featureId" ORDER BY "featureId";
SELECT "propertyType", count(*) FROM "Property" GROUP BY "propertyType" ORDER BY "propertyType";
SELECT "slug", count(*) FROM "PropertyFeature" GROUP BY "slug" HAVING count(*) > 1;
ROLLBACK;
