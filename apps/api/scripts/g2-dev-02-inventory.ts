/** G2-DEV-02: read-only per-ID evidence, stored beside the verified dump outside Git. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { Pool } from 'pg';

const root = resolve('F:/cursor/valorar-platform-backups');
const [mode, file] = process.argv.slice(2);
const manifest = file ? resolve(file) : '';
if (
  !['before', 'after'].includes(mode ?? '') ||
  !manifest.startsWith(root + sep) ||
  !existsSync(resolve(manifest, '..')) ||
  process.env.VALORAR_DATABASE_ENV !== 'development' ||
  process.env.NODE_ENV !== 'development' ||
  !process.env.DATABASE_URL
)
  throw new Error('Protected wrapper and existing backup folder required.');

const url = new URL(process.env.DATABASE_URL);
if (
  url.hostname !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech' ||
  url.hostname.includes('-pooler') ||
  url.pathname !== '/neondb'
)
  throw new Error('Original direct Development endpoint required.');

const tables = [
  'Property',
  'PropertyListing',
  'PropertyPrice',
  'PropertyImage',
  'PropertyFeatureAssignment',
  'PropertyAgentAccess',
  'Development',
  'DevelopmentImage',
  'DevelopmentTypology',
  'DevelopmentFeatureAssignment',
  'DevelopmentTypologyFeatureAssignment',
] as const;
type Table = (typeof tables)[number];
type Snapshot = Record<Table, Array<Record<string, unknown>>>;
type Visibility = {
  id: string;
  visible: boolean;
  publicationEnabled?: boolean;
  publicationDecidedAt?: Date | null;
};
const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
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
        throw new Error('Original Development database identity mismatch.');

      const { rows: columns } = await client.query<{
        column_name: string;
        column_default: string | null;
      }>(
        `SELECT column_name, column_default FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'Development'
          AND column_name IN ('publicationEnabled', 'publicationDecidedAt')`,
      );
      if (
        mode === 'before'
          ? columns.length !== 0
          : columns.length !== 2 ||
            !columns.some(
              (c) =>
                c.column_name === 'publicationEnabled' &&
                c.column_default === 'false',
            )
      )
        throw new Error(
          'Unexpected Development publication schema for inventory phase.',
        );

      const snapshot = {} as Snapshot;
      for (const table of tables) {
        const { rows } = await client.query<Record<string, unknown>>(
          `SELECT * FROM "${table}" ORDER BY id`,
        );
        snapshot[table] =
          table === 'Development' && mode === 'after'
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
      const { rows: visibility } = await client.query<Visibility>(`
        SELECT d.id, (d."isActive" AND d.title <> '' AND d."shortDescription" <> ''
          AND d.description <> '' AND EXISTS (
            SELECT 1 FROM "DevelopmentImage" i WHERE i."developmentId" = d.id
              AND i."tenantId" = d."tenantId" AND i."isCover" = true)) AS visible
          ${mode === 'after' ? ', d."publicationEnabled", d."publicationDecidedAt"' : ''}
        FROM "Development" d ORDER BY d.id`);
      if (visibility.length !== snapshot.Development.length)
        throw new Error(
          'Development inventory and visibility row count differ.',
        );
      const visibleIds = visibility
        .filter((row) => row.visible)
        .map((row) => row.id);
      const hiddenIds = visibility
        .filter((row) => !row.visible)
        .map((row) => row.id);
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
        const { rows: duplicate } =
          await client.query(`SELECT 1 FROM "Development"
          GROUP BY "tenantId", id HAVING count(*) > 1 LIMIT 1`);
        if (duplicate.length)
          throw new Error('Duplicate tenant/development keys.');
        writeFileSync(manifest, JSON.stringify(result, null, 2), {
          flag: 'wx',
        });
      } else {
        const before = JSON.parse(
          readFileSync(manifest, 'utf8'),
        ) as typeof result;
        if (JSON.stringify(before) !== JSON.stringify(result))
          throw new Error(
            'Per-ID historical rows, relations or exact visible/hidden IDs differ from preflight.',
          );
        if (
          visibility.some(
            (row) =>
              row.publicationEnabled !== row.visible ||
              row.publicationDecidedAt !== null,
          )
        )
          throw new Error(
            'Publication snapshot or historical decision date mismatch.',
          );
        const { rows: events } = await client.query(
          `SELECT id FROM "DevelopmentPublicationEvent" LIMIT 1`,
        );
        if (events.length)
          throw new Error('Unexpected historical publication event.');
        const { rows: constraints } = await client.query<{ conname: string }>(`
          SELECT conname FROM pg_constraint WHERE conrelid = '"DevelopmentPublicationEvent"'::regclass
          AND conname IN ('DevelopmentPublicationEvent_changed_check',
            'DevelopmentPublicationEvent_tenantId_developmentId_fkey',
            'DevelopmentPublicationEvent_tenantId_fkey')`);
        if (constraints.length !== 3)
          throw new Error('Publication event constraints missing.');
        const { rows: index } = await client.query(`SELECT 1 FROM pg_indexes
          WHERE schemaname = 'public' AND tablename = 'Development'
            AND indexname = 'Development_tenantId_id_key'`);
        if (index.length !== 1)
          throw new Error('Tenant-scoped Development unique index missing.');
        const { rows: publicIds } = await client.query<{ id: string }>(`
          SELECT d.id FROM "Development" d WHERE d."publicationEnabled" = true
            AND d."isActive" = true AND d.title <> '' AND d."shortDescription" <> ''
            AND d.description <> '' AND EXISTS (SELECT 1 FROM "DevelopmentImage" i
              WHERE i."developmentId" = d.id AND i."tenantId" = d."tenantId" AND i."isCover" = true)
          ORDER BY d.id`);
        if (
          JSON.stringify(publicIds.map((row) => row.id)) !==
          JSON.stringify(visibleIds)
        )
          throw new Error(
            'Public read-model predicate differs from historical visible IDs.',
          );
        const { rows: migration } = await client.query<{ checksum: string }>(`
          SELECT checksum FROM _prisma_migrations
          WHERE migration_name = '202612280001_development_explicit_publication'
            AND finished_at IS NOT NULL AND rolled_back_at IS NULL`);
        const sql = readFileSync(
          resolve(
            __dirname,
            '../prisma/migrations/202612280001_development_explicit_publication/migration.sql',
          ),
        );
        if (
          migration.length !== 1 ||
          migration[0].checksum !==
            createHash('sha256').update(sql).digest('hex')
        )
          throw new Error('Applied migration checksum mismatch.');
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
