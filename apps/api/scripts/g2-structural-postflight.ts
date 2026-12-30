import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';

if (
  process.env.VALORAR_DATABASE_ENV !== 'development' ||
  process.env.NODE_ENV !== 'development' ||
  !process.env.DATABASE_URL
) {
  throw new Error('G2 postflight requires the guarded Development wrapper.');
}

const migrationName = '202612210001_property_catalog_g2_structure';
const sql = readFileSync(
  resolve(
    __dirname,
    '..',
    'prisma',
    'migrations',
    migrationName,
    'migration.sql',
  ),
);
const expectedIndexes = [
  ...sql.toString().matchAll(/CREATE (?:UNIQUE )?INDEX "([^"]+)"/g),
].map((match) => match[1]);
const expectedForeignKeys = [
  ...sql.toString().matchAll(/ADD CONSTRAINT "([^"]+_fkey)" FOREIGN KEY/g),
].map((match) => match[1]);
const expectedChecks = [
  'PropertyFeatureApplicability_context_type_check',
  'PropertyFeature_optionSet_requires_group_check',
];
const expectedTables = [
  'PropertyTypeCatalog',
  'PropertySubtype',
  'PropertySubtypeType',
  'PropertyFeatureGroup',
  'PropertyFeatureOptionSet',
  'PropertyFeatureSynonym',
  'PropertyFeatureApplicability',
  'PropertyCatalogChange',
];
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const [identity] = (
      await client.query<{
        project: string;
        branch: string;
        endpoint: string;
        database: string;
        schema: string;
      }>(`
      SELECT current_setting('neon.project_id',true) AS project,
        current_setting('neon.branch_id',true) AS branch,
        current_setting('neon.endpoint_id',true) AS endpoint,
        current_database() AS database, current_schema() AS schema`)
    ).rows;
    if (
      identity?.project !== 'square-lab-71259415' ||
      identity.branch !== 'br-hidden-mud-ach3itrr' ||
      identity.endpoint !== 'ep-super-glade-ac3ywgv7' ||
      identity.database !== 'neondb' ||
      identity.schema !== 'public'
    ) {
      throw new Error('G2 postflight target identity mismatch');
    }
    const {
      rows: [migration],
    } = await client.query<{
      checksum: string;
      finished: boolean;
      rolledBack: boolean;
    }>(
      `
      SELECT checksum, finished_at IS NOT NULL AS finished, rolled_back_at IS NOT NULL AS "rolledBack"
      FROM "_prisma_migrations" WHERE migration_name=$1`,
      [migrationName],
    );
    const checksum = createHash('sha256').update(sql).digest('hex');
    if (
      !migration?.finished ||
      migration.rolledBack ||
      migration.checksum !== checksum
    ) {
      throw new Error('G2 applied migration checksum or completion mismatch');
    }
    const { rows: tables } = await client.query<{ table_name: string }>(`
      SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`);
    const missingTables = expectedTables.filter(
      (name) => !tables.some((table) => table.table_name === name),
    );
    const { rows: indexes } = await client.query<{ indexname: string }>(`
      SELECT indexname FROM pg_indexes WHERE schemaname='public'`);
    const missingIndexes = expectedIndexes.filter(
      (name) => !indexes.some((index) => index.indexname === name),
    );
    const { rows: constraints } = await client.query<{
      conname: string;
      contype: string;
    }>(`
      SELECT c.conname, c.contype FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='public'`);
    const missingForeignKeys = expectedForeignKeys.filter(
      (name) =>
        !constraints.some(
          (constraint) =>
            constraint.conname === name && constraint.contype === 'f',
        ),
    );
    const missingChecks = expectedChecks.filter(
      (name) =>
        !constraints.some(
          (constraint) =>
            constraint.conname === name && constraint.contype === 'c',
        ),
    );
    const { rows: columns } = await client.query<{
      table_name: string;
      column_name: string;
      is_nullable: string;
      column_default: string | null;
    }>(`
      SELECT table_name, column_name, is_nullable, column_default FROM information_schema.columns
      WHERE table_schema='public' AND ((table_name='Property' AND column_name='subtypeId') OR
        (table_name='PropertyFeature' AND column_name IN ('groupId','optionSetId','isFilterable','ruleState')))`);
    const col = (table: string, name: string) =>
      columns.find(
        (row) => row.table_name === table && row.column_name === name,
      );
    const validColumns =
      col('Property', 'subtypeId')?.is_nullable === 'YES' &&
      col('PropertyFeature', 'groupId')?.is_nullable === 'YES' &&
      col('PropertyFeature', 'optionSetId')?.is_nullable === 'YES' &&
      col('PropertyFeature', 'isFilterable')?.is_nullable === 'NO' &&
      col('PropertyFeature', 'isFilterable')?.column_default === 'false' &&
      col('PropertyFeature', 'ruleState')?.is_nullable === 'NO' &&
      col('PropertyFeature', 'ruleState')?.column_default?.includes('LEGACY');
    const {
      rows: [data],
    } = await client.query<Record<string, string>>(`
      SELECT (SELECT count(*) FROM "Property" WHERE "subtypeId" IS NOT NULL)::text AS "assignedSubtypes",
        (SELECT count(*) FROM "PropertyFeature" WHERE "groupId" IS NOT NULL OR "optionSetId" IS NOT NULL OR "isFilterable" OR "ruleState" <> 'LEGACY')::text AS "prematureFeatureChanges",
        (SELECT count(*) FROM "PropertyTypeCatalog")::text AS "typeRows",
        (SELECT count(*) FROM "PropertySubtype")::text AS "subtypeRows",
        (SELECT count(*) FROM "PropertySubtypeType")::text AS "subtypeLinkRows",
        (SELECT count(*) FROM "PropertyFeatureGroup")::text AS "groupRows",
        (SELECT count(*) FROM "PropertyFeatureOptionSet")::text AS "optionSetRows",
        (SELECT count(*) FROM "PropertyFeatureSynonym")::text AS "synonymRows",
        (SELECT count(*) FROM "PropertyFeatureApplicability")::text AS "applicabilityRows",
        (SELECT count(*) FROM "PropertyCatalogChange")::text AS "changeRows"`);
    const zero = Object.values(data).every((value) => value === '0');
    const summary = {
      identity,
      migrationName,
      checksum,
      expectedTables: expectedTables.length,
      missingTables,
      expectedIndexes: expectedIndexes.length,
      missingIndexes,
      expectedForeignKeys: expectedForeignKeys.length,
      missingForeignKeys,
      expectedChecks: expectedChecks.length,
      missingChecks,
      columns,
      validColumns,
      data,
      allNewFieldsAndTablesEmpty: zero,
    };
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    if (
      missingTables.length ||
      missingIndexes.length ||
      missingForeignKeys.length ||
      missingChecks.length ||
      !validColumns ||
      !zero
    ) {
      throw new Error(
        'G2 structural postflight failed; stop before initialization.',
      );
    }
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
