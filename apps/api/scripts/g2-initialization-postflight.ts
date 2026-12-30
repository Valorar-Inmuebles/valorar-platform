import { Pool, type QueryResultRow } from 'pg';
import { createHash } from 'node:crypto';
import {
  G2_FEATURES,
  G2_GROUPS,
  G2_OPTION_SETS,
  G2_PROPERTY_TYPES,
  G2_SUBTYPES,
  G2_SYNONYMS,
} from '../prisma/g2-catalog-data';
import { buildG2Applicability } from '../prisma/initialize-g2-catalog';

if (
  process.env.VALORAR_DATABASE_ENV !== 'development' ||
  process.env.NODE_ENV !== 'development' ||
  !process.env.DATABASE_URL
) {
  throw new Error(
    'G2 catalog postflight requires guarded Development wrapper.',
  );
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const fingerprintTables = [
  'PropertyTypeCatalog',
  'PropertySubtype',
  'PropertySubtypeType',
  'PropertyFeatureGroup',
  'PropertyFeatureOptionSet',
  'PropertyFeatureSynonym',
  'PropertyFeatureApplicability',
  'PropertyCatalogChange',
  'PropertyFeature',
  'PropertyFeatureAssignment',
  'DevelopmentFeatureAssignment',
  'DevelopmentTypologyFeatureAssignment',
] as const;

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const query = async <T extends QueryResultRow>(sql: string): Promise<T[]> =>
      (await client.query<T>(sql)).rows;
    const [identity] = await query<{
      project: string;
      branch: string;
      endpoint: string;
      database: string;
      schema: string;
    }>(`
      SELECT current_setting('neon.project_id',true) AS project,
        current_setting('neon.branch_id',true) AS branch,
        current_setting('neon.endpoint_id',true) AS endpoint,
        current_database() AS database, current_schema() AS schema`);
    if (
      identity?.project !== 'square-lab-71259415' ||
      identity.branch !== 'br-hidden-mud-ach3itrr' ||
      identity.endpoint !== 'ep-super-glade-ac3ywgv7' ||
      identity.database !== 'neondb' ||
      identity.schema !== 'public'
    ) {
      throw new Error('G2 catalog postflight target identity mismatch.');
    }
    const types = await query<{
      code: string;
      label: string;
      isActive: boolean;
    }>(`
      SELECT code::text, label, "isActive" FROM "PropertyTypeCatalog" ORDER BY code`);
    const subtypes = await query<{
      id: string;
      code: string;
      name: string;
      isActive: boolean;
    }>(`
      SELECT id, code, name, "isActive" FROM "PropertySubtype" ORDER BY code`);
    const subtypeLinks = await query<{ code: string; propertyType: string }>(`
      SELECT s.code, st."propertyType"::text AS "propertyType" FROM "PropertySubtypeType" st
      JOIN "PropertySubtype" s ON s.id=st."subtypeId" ORDER BY s.code, st."propertyType"`);
    const groups = await query<{
      id: string;
      code: string;
      name: string;
      isActive: boolean;
    }>(`
      SELECT id, code, name, "isActive" FROM "PropertyFeatureGroup" ORDER BY code`);
    const sets = await query<{
      id: string;
      code: string;
      name: string;
      groupCode: string;
      selectionMode: string;
      isActive: boolean;
    }>(`
      SELECT o.id, o.code, o.name, g.code AS "groupCode", o."selectionMode"::text AS "selectionMode", o."isActive"
      FROM "PropertyFeatureOptionSet" o JOIN "PropertyFeatureGroup" g ON g.id=o."groupId" ORDER BY o.code`);
    const features = await query<{
      id: string;
      slug: string;
      category: string;
      isActive: boolean;
      groupCode: string | null;
      optionCode: string | null;
      ruleState: string;
      isFilterable: boolean;
    }>(`
      SELECT f.id, f.slug, f.category::text, f."isActive", g.code AS "groupCode", o.code AS "optionCode",
        f."ruleState"::text AS "ruleState", f."isFilterable" FROM "PropertyFeature" f
      LEFT JOIN "PropertyFeatureGroup" g ON g.id=f."groupId"
      LEFT JOIN "PropertyFeatureOptionSet" o ON o.id=f."optionSetId" ORDER BY f.slug`);
    const synonyms = await query<{
      featureId: string;
      term: string;
      normalizedTerm: string;
    }>(`
      SELECT "featureId", term, "normalizedTerm" FROM "PropertyFeatureSynonym" ORDER BY "featureId", "normalizedTerm"`);
    const rules = await query<{
      featureId: string;
      context: string;
      propertyType: string | null;
      isActive: boolean;
    }>(`
      SELECT "featureId", context::text, "propertyType"::text, "isActive" FROM "PropertyFeatureApplicability"
      ORDER BY "featureId", context, "propertyType"`);
    const [counts] = await query<Record<string, string>>(`
      SELECT (SELECT count(*) FROM "Property")::text AS properties,
        (SELECT count(*) FROM "Development")::text AS developments,
        (SELECT count(*) FROM "DevelopmentTypology")::text AS typologies,
        (SELECT count(*) FROM "PropertyFeatureAssignment")::text AS "propertyAssignments",
        (SELECT count(*) FROM "DevelopmentFeatureAssignment")::text AS "developmentAssignments",
        (SELECT count(*) FROM "DevelopmentTypologyFeatureAssignment")::text AS "typologyAssignments",
        (SELECT count(*) FROM "Property" WHERE "subtypeId" IS NOT NULL)::text AS "assignedSubtypes",
        (SELECT count(*) FROM "PropertyCatalogChange")::text AS "catalogChanges",
        (SELECT count(*) FROM "PropertyFeature" WHERE "ruleState" <> 'LEGACY')::text AS "enforcedFeatures",
        (SELECT count(*) FROM "PropertyFeatureAssignment" WHERE "value" IS NOT NULL)::text AS "populatedPropertyValues"`);
    const violations: string[] = [];
    if (
      types.length !== G2_PROPERTY_TYPES.length ||
      G2_PROPERTY_TYPES.some(
        (spec) =>
          !types.some(
            (row) =>
              row.code === spec.code &&
              row.label === spec.label &&
              row.isActive,
          ),
      )
    )
      violations.push('property types');
    if (
      subtypes.length !== G2_SUBTYPES.length ||
      G2_SUBTYPES.some(
        (spec) =>
          !subtypes.some(
            (row) =>
              row.code === spec.code && row.name === spec.name && row.isActive,
          ),
      )
    )
      violations.push('subtypes');
    const expectedSubtypeLinks = G2_SUBTYPES.flatMap((spec) =>
      spec.types.map((type) => `${spec.code}/${type}`),
    ).sort();
    if (
      JSON.stringify(
        subtypeLinks.map((row) => `${row.code}/${row.propertyType}`).sort(),
      ) !== JSON.stringify(expectedSubtypeLinks)
    )
      violations.push('subtype/type links');
    if (
      groups.length !== G2_GROUPS.length ||
      G2_GROUPS.some(
        (spec) =>
          !groups.some(
            (row) =>
              row.code === spec.code && row.name === spec.name && row.isActive,
          ),
      )
    )
      violations.push('groups');
    if (
      sets.length !== G2_OPTION_SETS.length ||
      G2_OPTION_SETS.some(
        (spec) =>
          !sets.some(
            (row) =>
              row.code === spec.code &&
              row.name === spec.name &&
              row.groupCode === spec.group &&
              row.selectionMode === 'MULTIPLE' &&
              row.isActive,
          ),
      )
    )
      violations.push('option sets');
    if (
      features.length !== 44 ||
      features.some(
        (row) =>
          !G2_FEATURES[row.slug] ||
          row.groupCode !== G2_FEATURES[row.slug].group ||
          row.optionCode !== (G2_FEATURES[row.slug].optionSet ?? null) ||
          row.ruleState !== 'LEGACY' ||
          row.isFilterable,
      )
    )
      violations.push('feature metadata');
    const ids = new Map(features.map(({ id, slug }) => [slug, id]));
    const expectedSynonyms = Object.entries(G2_SYNONYMS)
      .flatMap(([slug, terms]) =>
        terms.map(
          (term) =>
            `${ids.get(slug)}/${term}/${term
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase()}`,
        ),
      )
      .sort();
    if (
      JSON.stringify(
        synonyms
          .map((row) => `${row.featureId}/${row.term}/${row.normalizedTerm}`)
          .sort(),
      ) !== JSON.stringify(expectedSynonyms)
    )
      violations.push('synonyms');
    const expectedRules = buildG2Applicability(ids)
      .map((row) => `${row.featureId}/${row.context}/${row.propertyType ?? ''}`)
      .sort();
    if (
      rules.some((row) => !row.isActive) ||
      JSON.stringify(
        rules
          .map(
            (row) =>
              `${row.featureId}/${row.context}/${row.propertyType ?? ''}`,
          )
          .sort(),
      ) !== JSON.stringify(expectedRules)
    )
      violations.push('applicability');
    if (
      counts.properties !== '753' ||
      counts.developments !== '0' ||
      counts.typologies !== '0' ||
      counts.propertyAssignments !== '181' ||
      counts.developmentAssignments !== '0' ||
      counts.typologyAssignments !== '0' ||
      counts.assignedSubtypes !== '0' ||
      counts.catalogChanges !== '0' ||
      counts.enforcedFeatures !== '0' ||
      counts.populatedPropertyValues !== '0'
    )
      violations.push('historical counts or activation');

    const fingerprints: Record<string, string> = {};
    for (const table of fingerprintTables) {
      // Allowlisted table names; order by all row fields in their JSON form
      // so a rerun compares content, IDs and timestamps, not just counts.
      const rows = await query<{ row: object }>(
        `SELECT row_to_json(t) AS row FROM "${table}" t`,
      );
      const serialized = rows
        .map(({ row }) => JSON.stringify(row))
        .sort()
        .join('\n');
      fingerprints[table] = createHash('sha256')
        .update(serialized)
        .digest('hex');
    }
    const result = {
      identity,
      counts,
      catalog: {
        types: types.length,
        subtypes: subtypes.length,
        subtypeLinks: subtypeLinks.length,
        groups: groups.length,
        optionSets: sets.length,
        features: features.length,
        mappedFeatures: features.filter((row) => row.groupCode !== null).length,
        synonyms: synonyms.length,
        applicability: rules.length,
        applicabilityByContext: Object.fromEntries(
          [...new Set(rules.map((row) => row.context))]
            .sort()
            .map((context) => [
              context,
              rules.filter((row) => row.context === context).length,
            ]),
        ),
      },
      fingerprints,
      violations,
    };
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (violations.length)
      throw new Error('G2 catalog postflight failed; stop before rerun.');
    await client.query('ROLLBACK');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

void main()
  .catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  })
  .finally(async () => pool.end());
