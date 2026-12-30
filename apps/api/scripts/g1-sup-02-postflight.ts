/** Read-only postflight for the separately authorized Development application. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { Pool } from 'pg';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';

const apiDirectory = resolve(__dirname, '..');
const devPath = resolve(apiDirectory, '.env.development.local');
if (!existsSync(devPath))
  throw new Error('Development environment is required.');
const dev = parse(readFileSync(devPath));
const baselinePath = resolve(apiDirectory, '.env');
const baseline = existsSync(baselinePath)
  ? parse(readFileSync(baselinePath))
  : {};
const safety = validateDevelopmentDatabaseTarget({
  databaseUrl: dev.DATABASE_URL,
  databaseEnvironment: dev.VALORAR_DATABASE_ENV,
  nodeEnvironment: dev.NODE_ENV,
  baselineDatabaseUrl: baseline.DATABASE_URL,
});
if (!safety.ok)
  throw new Error(
    `Development safety check failed: ${safety.errors.join('; ')}`,
  );

async function main() {
  const pool = new Pool({ connectionString: dev.DATABASE_URL });
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const {
      rows: [identity],
    } = await client.query<{
      project: string;
      branch: string;
      endpoint: string;
      database: string;
      schema: string;
    }>(`SELECT current_setting('neon.project_id', true) AS project,
      current_setting('neon.branch_id', true) AS branch,
      current_setting('neon.endpoint_id', true) AS endpoint,
      current_database() AS database, current_schema() AS schema`);
    if (
      identity?.project !== 'square-lab-71259415' ||
      identity.branch !== 'br-hidden-mud-ach3itrr' ||
      identity.endpoint !== 'ep-super-glade-ac3ywgv7' ||
      identity.database !== 'neondb' ||
      identity.schema !== 'public'
    )
      throw new Error('Development database identity mismatch.');

    const migrationName =
      '202612270001_property_surfaces_price_currency_unique';
    const sql = readFileSync(
      resolve(
        apiDirectory,
        'prisma',
        'migrations',
        migrationName,
        'migration.sql',
      ),
    );
    const expectedChecksum = createHash('sha256').update(sql).digest('hex');
    const { rows: migrations } = await client.query<{
      checksum: string;
      finished: boolean;
    }>(
      `SELECT checksum, (finished_at IS NOT NULL AND rolled_back_at IS NULL) AS finished
       FROM _prisma_migrations WHERE migration_name = $1`,
      [migrationName],
    );
    const { rows: columns } = await client.query<{
      column_name: string;
      data_type: string;
      numeric_precision: number | null;
      numeric_scale: number | null;
      is_nullable: string;
      column_default: string | null;
    }>(
      `SELECT column_name, data_type, numeric_precision, numeric_scale, is_nullable, column_default
       FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Property'
         AND column_name IN ('totalArea','totalAreaUnit','semiCoveredArea','propertyPlantCount')`,
    );
    const byName = new Map(columns.map((c) => [c.column_name, c]));
    const area = byName.get('totalArea');
    const semi = byName.get('semiCoveredArea');
    const plants = byName.get('propertyPlantCount');
    const unit = byName.get('totalAreaUnit');
    if (
      migrations.length !== 1 ||
      !migrations[0]?.finished ||
      migrations[0].checksum !== expectedChecksum ||
      area?.numeric_precision !== 14 ||
      area.numeric_scale !== 2 ||
      semi?.numeric_precision !== 10 ||
      semi.numeric_scale !== 2 ||
      plants?.data_type !== 'integer' ||
      unit?.data_type !== 'USER-DEFINED' ||
      [semi, plants, unit].some(
        (c) => c?.is_nullable !== 'YES' || c.column_default !== null,
      )
    )
      throw new Error(
        'Migration checksum, columns, precision or nullability mismatch.',
      );

    const {
      rows: [constraints],
    } = await client.query<{
      unique_index: boolean;
      semi_check: boolean;
      plants_check: boolean;
    }>(
      `SELECT EXISTS(SELECT 1 FROM pg_index WHERE indexrelid = '"PropertyPrice_listingId_currency_key"'::regclass
         AND indisunique AND indisvalid) AS unique_index,
       EXISTS(SELECT 1 FROM pg_constraint WHERE conname = 'Property_semiCoveredArea_range_check' AND convalidated) AS semi_check,
       EXISTS(SELECT 1 FROM pg_constraint WHERE conname = 'Property_propertyPlantCount_range_check' AND convalidated) AS plants_check`,
    );
    const {
      rows: [totals],
    } = await client.query<{
      properties: string;
      prices: string;
      duplicate_groups: string;
      orphan_units: string;
    }>(
      `SELECT (SELECT count(*)::text FROM "Property") AS properties,
        (SELECT count(*)::text FROM "PropertyPrice") AS prices,
        (SELECT count(*)::text FROM (SELECT 1 FROM "PropertyPrice" GROUP BY "listingId",currency HAVING count(*) > 1) duplicates) AS duplicate_groups,
        (SELECT count(*)::text FROM "Property" WHERE "totalAreaUnit" IS NOT NULL AND "totalArea" IS NULL) AS orphan_units`,
    );
    if (
      !constraints?.unique_index ||
      !constraints.semi_check ||
      !constraints.plants_check ||
      totals?.duplicate_groups !== '0' ||
      totals.orphan_units !== '0'
    )
      throw new Error('Postflight invariant mismatch.');
    process.stdout.write(
      `${JSON.stringify({ identity, migrationName, checksum: expectedChecksum, columns, constraints, totals }, null, 2)}\n`,
    );
    await client.query('ROLLBACK');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
