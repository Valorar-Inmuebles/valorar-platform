import { Pool } from 'pg';

if (
  process.env.VALORAR_DATABASE_ENV !== 'development' ||
  process.env.NODE_ENV !== 'development' ||
  !process.env.DATABASE_URL
) {
  throw new Error(
    'Run through the guarded db:dev:geo-catalog-preflight command',
  );
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function inspect() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const identity = (
      await client.query<{
        project: string | null;
        branch: string | null;
        endpoint: string | null;
        database: string;
      }>(`
      SELECT current_setting('neon.project_id', true) AS project,
        current_setting('neon.branch_id', true) AS branch,
        current_setting('neon.endpoint_id', true) AS endpoint,
        current_database() AS database`)
    ).rows[0];
    if (
      identity?.project !== 'square-lab-71259415' ||
      identity.branch !== 'br-hidden-mud-ach3itrr' ||
      identity.endpoint !== 'ep-super-glade-ac3ywgv7' ||
      identity.database !== 'neondb'
    ) {
      throw new Error('Unexpected Neon project/branch/endpoint/database');
    }
    const columns = (
      await client.query<{ table_name: string; column_name: string }>(`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('Locality', 'Neighborhood', 'SubNeighborhood', 'Department')
        AND column_name IN ('isActive', 'catalogStatus') ORDER BY table_name, column_name`)
    ).rows;
    const counts = (
      await client.query<{
        localities: string;
        selectable: string;
        legacy: string;
        neighborhoods: string;
        subneighborhoods: string;
        migrations: string;
        operationTable: string | null;
      }>(`
      SELECT (SELECT COUNT(*) FROM "Locality")::text AS localities,
        (SELECT COUNT(*) FROM "Locality" WHERE "catalogStatus" = 'V2_SELECTABLE')::text AS selectable,
        (SELECT COUNT(*) FROM "Locality" WHERE "catalogStatus" = 'LEGACY_PENDING')::text AS legacy,
        (SELECT COUNT(*) FROM "Neighborhood")::text AS neighborhoods,
        (SELECT COUNT(*) FROM "SubNeighborhood")::text AS subneighborhoods,
        (SELECT COUNT(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::text AS migrations,
        to_regclass('public."GeoCatalogOperation"')::text AS "operationTable"`)
    ).rows[0];
    if (
      columns.some(
        (c) =>
          (c.table_name === 'Locality' || c.table_name === 'Neighborhood') &&
          c.column_name === 'isActive',
      )
    ) {
      throw new Error(
        'Lifecycle column already exists; review migration status before applying',
      );
    }
    if (
      !columns.some(
        (c) => c.table_name === 'Department' && c.column_name === 'isActive',
      ) ||
      !columns.some(
        (c) =>
          c.table_name === 'SubNeighborhood' && c.column_name === 'isActive',
      )
    ) {
      throw new Error(
        'Expected parent/subneighborhood lifecycle columns are absent',
      );
    }
    if (counts?.operationTable)
      throw new Error(
        'Operation table already exists; review migration status',
      );
    process.stdout.write(
      `${JSON.stringify({ identity, columns, counts }, null, 2)}\n`,
    );
    await client.query('ROLLBACK');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
void inspect()
  .catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : 'Preflight error'}\n`,
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
