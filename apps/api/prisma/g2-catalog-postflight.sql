-- Read-only AFTER a separately authorized schema migration and initialization.
-- Compare the three assignment/tenant/value aggregates and all historical IDs
-- with the saved preflight output. Never infer success from counts alone.
BEGIN READ ONLY;
SELECT "code", "label", "isActive" FROM "PropertyTypeCatalog" ORDER BY "sortOrder";
SELECT "code", "name", "isActive" FROM "PropertySubtype" ORDER BY "code";
SELECT "code", "name", "isActive" FROM "PropertyFeatureGroup" ORDER BY "sortOrder";
SELECT "code", "selectionMode", "groupId" FROM "PropertyFeatureOptionSet" ORDER BY "code";
SELECT "slug", "id", "name", "category", "isActive", "sortOrder", "groupId", "optionSetId", "ruleState"
FROM "PropertyFeature" ORDER BY "slug";
SELECT count(*) AS migrated_properties_with_subtype FROM "Property" WHERE "subtypeId" IS NOT NULL;
SELECT "featureId", count(*) AS assignments, count(DISTINCT "tenantId") AS tenants,
       count(*) FILTER (WHERE "value" IS NOT NULL) AS populated_values
FROM "PropertyFeatureAssignment" GROUP BY "featureId" ORDER BY "featureId";
SELECT "featureId", count(*) AS assignments, count(DISTINCT "tenantId") AS tenants,
       count(*) FILTER (WHERE "value" IS NOT NULL) AS populated_values
FROM "DevelopmentFeatureAssignment" GROUP BY "featureId" ORDER BY "featureId";
SELECT "featureId", count(*) AS assignments, count(DISTINCT "tenantId") AS tenants,
       count(*) FILTER (WHERE "value" IS NOT NULL) AS populated_values
FROM "DevelopmentTypologyFeatureAssignment" GROUP BY "featureId" ORDER BY "featureId";
SELECT count(*) AS enabled_new_rules FROM "PropertyFeature" WHERE "ruleState" = 'ENFORCED';
SELECT "context", count(*) FROM "PropertyFeatureApplicability" GROUP BY "context" ORDER BY "context";
SELECT "slug", count(*) FROM "PropertyFeature" GROUP BY "slug" HAVING count(*) > 1;
ROLLBACK;
