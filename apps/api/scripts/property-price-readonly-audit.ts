import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { Pool } from 'pg';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';

const apiDirectory = resolve(__dirname, '..');
const developmentPath = resolve(apiDirectory, '.env.development.local');
if (!existsSync(developmentPath))
  throw new Error('Development environment is required.');
const development = parse(readFileSync(developmentPath));
const baselinePath = resolve(apiDirectory, '.env');
const baseline = existsSync(baselinePath)
  ? parse(readFileSync(baselinePath))
  : {};
const safety = validateDevelopmentDatabaseTarget({
  databaseUrl: development.DATABASE_URL,
  databaseEnvironment: development.VALORAR_DATABASE_ENV,
  nodeEnvironment: development.NODE_ENV,
  baselineDatabaseUrl: baseline.DATABASE_URL,
});
if (!safety.ok)
  throw new Error(
    `Development safety check failed: ${safety.errors.join('; ')}`,
  );

const pool = new Pool({ connectionString: development.DATABASE_URL });
async function main() {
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
    ) {
      throw new Error('Development database identity mismatch.');
    }
    const {
      rows: [totals],
    } = await client.query<{ prices: string; listings: string }>(
      `SELECT count(*)::text AS prices, count(DISTINCT "listingId")::text AS listings FROM "PropertyPrice"`,
    );
    const { rows: duplicates } = await client.query<{
      tenantId: string;
      listingId: string;
      currency: string;
      count: string;
      priceIds: string[];
    }>(`SELECT "tenantId", "listingId", currency::text, count(*)::text,
      array_agg(id ORDER BY "createdAt", id) AS "priceIds"
      FROM "PropertyPrice" GROUP BY "tenantId", "listingId", currency
      HAVING count(*) > 1 ORDER BY "tenantId", "listingId", currency`);
    process.stdout.write(
      `${JSON.stringify({ identity, totals, duplicateGroups: duplicates.length, duplicates }, null, 2)}\n`,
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
