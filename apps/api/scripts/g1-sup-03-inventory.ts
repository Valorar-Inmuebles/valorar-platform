/** Read-only row inventory. Writes only a local manifest outside the repository. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { Pool } from 'pg';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';

const apiDirectory = resolve(__dirname, '..');
const envPath = resolve(apiDirectory, '.env.development.local');
if (!existsSync(envPath))
  throw new Error('Development environment is required.');
const dev = parse(readFileSync(envPath));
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
if (
  !safety.ok ||
  safety.target.host !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech'
)
  throw new Error('Original direct Development endpoint required.');

const [mode, manifestPath] = process.argv.slice(2);
if (
  !['before', 'after'].includes(mode ?? '') ||
  !manifestPath ||
  !resolve(manifestPath).startsWith(
    resolve('F:/cursor/valorar-platform-backups') + '\\',
  )
)
  throw new Error(
    'Usage: g1-sup-03-inventory.ts before|after F:/cursor/valorar-platform-backups/<folder>/inventory.json',
  );

const addedColumns = new Set([
  'semiCoveredArea',
  'propertyPlantCount',
  'totalAreaUnit',
]);
function digest(rows: Record<string, unknown>[], omitNew: boolean) {
  const normalized = rows.map((row) =>
    omitNew
      ? Object.fromEntries(
          Object.entries(row).filter(([key]) => !addedColumns.has(key)),
        )
      : row,
  );
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

async function main() {
  const pool = new Pool({ connectionString: dev.DATABASE_URL });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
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

      const snapshot: Record<string, { count: number; sha256: string }> = {};
      for (const table of [
        'Property',
        'PropertyListing',
        'PropertyPrice',
      ] as const) {
        const { rows } = await client.query<Record<string, unknown>>(
          `SELECT * FROM "${table}" ORDER BY id`,
        );
        snapshot[table] = {
          count: rows.length,
          sha256: digest(rows, mode === 'after' && table === 'Property'),
        };
        if (
          mode === 'after' &&
          table === 'Property' &&
          rows.some((row) => [...addedColumns].some((key) => row[key] !== null))
        )
          throw new Error(
            'New property columns are not NULL in all historical rows.',
          );
      }
      const { rows: areaSummary } = await client.query<{
        propertyType: string;
        count: string;
        total: string;
        covered: string;
        uncovered: string;
        front: string;
        depth: string;
      }>(`SELECT "propertyType"::text, count(*)::text,
          count("totalArea")::text AS total, count("coveredArea")::text AS covered,
          count("uncoveredArea")::text AS uncovered, count("lotFront")::text AS front,
          count("lotDepth")::text AS depth
          FROM "Property" GROUP BY "propertyType" ORDER BY "propertyType"`);
      const { rows: priceSummary } = await client.query<{
        currency: string;
        count: string;
        amountSum: string;
        primaryCount: string;
      }>(`SELECT currency::text, count(*)::text, sum(amount)::text AS "amountSum",
          count(*) FILTER (WHERE "isPrimary")::text AS "primaryCount"
          FROM "PropertyPrice" GROUP BY currency ORDER BY currency`);
      const {
        rows: [duplicates],
      } = await client.query<{ groups: string }>(
        `SELECT count(*)::text AS groups FROM (
          SELECT 1 FROM "PropertyPrice" GROUP BY "listingId",currency HAVING count(*) > 1
        ) duplicate_groups`,
      );
      if (duplicates?.groups !== '0')
        throw new Error('Duplicate price currencies: stop without migration.');
      const result = {
        identity,
        snapshot,
        areaSummary,
        priceSummary,
        duplicateGroups: duplicates.groups,
      };
      if (mode === 'before')
        writeFileSync(manifestPath, JSON.stringify(result, null, 2), {
          flag: 'wx',
        });
      else {
        const before = JSON.parse(
          readFileSync(manifestPath, 'utf8'),
        ) as typeof result;
        if (JSON.stringify(result) !== JSON.stringify(before))
          throw new Error(
            'Historical property, listing or price inventory changed since preflight.',
          );
      }
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      await client.query('ROLLBACK');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}
void main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
