/** G2-COM-02: protected read-only, per-ID migration evidence outside Git. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { parse } from 'dotenv';
import { Pool } from 'pg';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';

const api = resolve(__dirname, '..');
const root = resolve('F:/cursor/valorar-platform-backups');
const [mode, file] = process.argv.slice(2);
const manifest = file ? resolve(file) : '';
if (
  !['before', 'after'].includes(mode ?? '') ||
  !manifest.startsWith(root + sep) ||
  !existsSync(resolve(manifest, '..'))
)
  throw new Error(
    'Usage: g2-com-02-inventory.ts before|after <existing backup folder>/g2-com-02-inventory.json',
  );
const envFile = resolve(api, '.env.development.local');
if (!existsSync(envFile)) throw new Error('Development environment required.');
const dev = parse(readFileSync(envFile));
const baseline = resolve(api, '.env');
const safety = validateDevelopmentDatabaseTarget({
  databaseUrl: dev.DATABASE_URL,
  databaseEnvironment: dev.VALORAR_DATABASE_ENV,
  nodeEnvironment: dev.NODE_ENV,
  baselineDatabaseUrl: existsSync(baseline)
    ? parse(readFileSync(baseline)).DATABASE_URL
    : undefined,
});
if (
  !safety.ok ||
  safety.target.host !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech' ||
  safety.target.endpoint !== 'ep-super-glade-ac3ywgv7' ||
  safety.target.database !== 'neondb'
)
  throw new Error('Original direct Development endpoint required.');

const tables = [
  'Property',
  'PropertyListing',
  'PropertyPrice',
  'PropertyImage',
  'PropertyFeatureAssignment',
  'PropertyAgentAccess',
] as const;
type Snapshot = Record<(typeof tables)[number], Array<Record<string, unknown>>>;
type Visibility = {
  id: string;
  visible: boolean;
  publicationEnabled?: boolean;
  publicationDecidedAt?: Date | null;
};
const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function main() {
  const pool = new Pool({ connectionString: dev.DATABASE_URL, max: 1 });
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
      }>(
        `SELECT current_setting('neon.project_id', true) AS project,
           current_setting('neon.branch_id', true) AS branch,
           current_setting('neon.endpoint_id', true) AS endpoint,
           current_database() AS database, current_schema() AS schema`,
      );
      if (
        identity?.project !== 'square-lab-71259415' ||
        identity.branch !== 'br-hidden-mud-ach3itrr' ||
        identity.endpoint !== 'ep-super-glade-ac3ywgv7' ||
        identity.database !== 'neondb' ||
        identity.schema !== 'public'
      )
        throw new Error('Original Development database identity mismatch.');

      const { rows: columns } = await client.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND
          table_name = 'PropertyListing' AND column_name IN ('publicationEnabled','publicationDecidedAt')`,
      );
      if (columns.length !== (mode === 'before' ? 0 : 2))
        throw new Error('Unexpected migration schema for inventory phase.');
      const snapshot = {} as Snapshot;
      for (const table of tables) {
        const { rows } = await client.query<Record<string, unknown>>(
          `SELECT * FROM "${table}" ORDER BY id`,
        );
        snapshot[table] =
          table === 'PropertyListing' && mode === 'after'
            ? rows.map((row) =>
                Object.fromEntries(
                  Object.entries(row).filter(
                    ([key]) =>
                      key !== 'publicationEnabled' &&
                      key !== 'publicationDecidedAt',
                  ),
                ),
              )
            : rows;
      }
      const { rows: visibility } = await client.query<Visibility>(
        `SELECT l.id,
           (p."isActive" AND EXISTS (SELECT 1 FROM "PropertyImage" i WHERE i."propertyId" = p.id
             AND i."tenantId" = p."tenantId" AND i."isCover")
             AND (l.status IN ('RESERVED','CLOSED') OR (l.status = 'ACTIVE' AND EXISTS
               (SELECT 1 FROM "PropertyPrice" price WHERE price."listingId" = l.id
                AND price."tenantId" = l."tenantId" AND price."isPrimary")))) AS visible
           ${mode === 'after' ? ', l."publicationEnabled", l."publicationDecidedAt"' : ''}
         FROM "PropertyListing" l JOIN "Property" p ON p.id = l."propertyId"
           AND p."tenantId" = l."tenantId" ORDER BY l.id`,
      );
      if (visibility.length !== snapshot.PropertyListing.length)
        throw new Error('Orphan or cross-tenant listing detected.');
      const visibleIds = visibility
        .filter((item) => item.visible)
        .map((item) => item.id);
      const hiddenIds = visibility
        .filter((item) => !item.visible)
        .map((item) => item.id);
      const tableSummary = Object.fromEntries(
        tables.map((table) => [
          table,
          {
            count: snapshot[table].length,
            sha256: digest(snapshot[table]),
          },
        ]),
      );
      const result = {
        identity,
        tableSummary,
        visibility: { visibleIds, hiddenIds },
        snapshot,
      };
      if (mode === 'before') {
        writeFileSync(manifest, JSON.stringify(result, null, 2), {
          flag: 'wx',
        });
      } else {
        const before = JSON.parse(
          readFileSync(manifest, 'utf8'),
        ) as typeof result;
        if (
          JSON.stringify(before.identity) !== JSON.stringify(identity) ||
          JSON.stringify(before.tableSummary) !==
            JSON.stringify(tableSummary) ||
          JSON.stringify(before.visibility.visibleIds) !==
            JSON.stringify(visibleIds) ||
          JSON.stringify(before.visibility.hiddenIds) !==
            JSON.stringify(hiddenIds) ||
          JSON.stringify(before.snapshot) !== JSON.stringify(snapshot)
        )
          throw new Error(
            'Historical rows, relations or exact visible/hidden listing IDs differ from preflight.',
          );
        if (
          visibility.some(
            (row) =>
              row.publicationEnabled !== row.visible ||
              row.publicationDecidedAt !== null,
          )
        )
          throw new Error(
            'New publication snapshot or historical decision dates mismatch.',
          );
      }
      await client.query('ROLLBACK');
      process.stdout.write(
        `${JSON.stringify(
          {
            identity,
            tableSummary,
            visibility: {
              visible: visibleIds.length,
              hidden: hiddenIds.length,
              visibleIdsSha256: digest(visibleIds),
              hiddenIdsSha256: digest(hiddenIds),
            },
            comparedPerId: mode === 'after',
          },
          null,
          2,
        )}\n`,
      );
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
