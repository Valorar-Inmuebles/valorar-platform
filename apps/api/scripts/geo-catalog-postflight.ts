import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';

if (
  process.env.VALORAR_DATABASE_ENV !== 'development' ||
  process.env.NODE_ENV !== 'development' ||
  !process.env.DATABASE_URL
)
  throw new Error(
    'Run through the protected db:dev:geo-catalog-postflight command',
  );

const migration = '202612200001_geo_catalog_basic_admin';
const sql = readFileSync(
  resolve(__dirname, '..', 'prisma', 'migrations', migration, 'migration.sql'),
);
// Git checkouts on Windows can use CRLF even though the applied SQL was LF.
// Compare the canonical migration content; do not change an applied migration.
const expectedChecksum = createHash('sha256')
  .update(sql.toString('utf8').replace(/\r\n/g, '\n'))
  .digest('hex');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function postflight() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const identity = (
      await client.query<{
        project: string;
        branch: string;
        endpoint: string;
        database: string;
        schema: string;
      }>(`
      SELECT current_setting('neon.project_id',true) project, current_setting('neon.branch_id',true) branch,
        current_setting('neon.endpoint_id',true) endpoint, current_database() database, current_schema() schema`)
    ).rows[0];
    if (
      identity?.project !== 'square-lab-71259415' ||
      identity.branch !== 'br-hidden-mud-ach3itrr' ||
      identity.endpoint !== 'ep-super-glade-ac3ywgv7' ||
      identity.database !== 'neondb' ||
      identity.schema !== 'public'
    )
      throw new Error('Unexpected Neon Development identity');
    const migrations = (
      await client.query<{
        total: string;
        geo: string;
        checksum: string | null;
        failures: string;
      }>(
        `
      SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::text total,
        count(*) FILTER (WHERE migration_name=$1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL)::text geo,
        max(checksum) FILTER (WHERE migration_name=$1 AND finished_at IS NOT NULL)::text checksum,
        count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)::text failures
      FROM "_prisma_migrations"`,
        [migration],
      )
    ).rows[0];
    if (
      migrations?.total !== '44' ||
      migrations.geo !== '1' ||
      migrations.failures !== '0' ||
      migrations.checksum !== expectedChecksum
    )
      throw new Error('Migration count, status or SQL checksum differs');
    const columns = (
      await client.query<{
        table_name: string;
        column_name: string;
        column_default: string | null;
        is_nullable: string;
      }>(`
      SELECT table_name,column_name,column_default,is_nullable FROM information_schema.columns
      WHERE table_schema='public' AND table_name IN ('Locality','Neighborhood') AND column_name='isActive' ORDER BY table_name`)
    ).rows;
    if (
      columns.length !== 2 ||
      columns.some((c) => c.column_default !== 'true' || c.is_nullable !== 'NO')
    )
      throw new Error('Expected two NOT NULL DEFAULT true lifecycle columns');
    const counts = (
      await client.query<Record<string, string>>(`
      SELECT (SELECT count(*) FROM "Locality")::text localities,
        (SELECT count(*) FROM "Locality" WHERE "catalogStatus"='V2_SELECTABLE')::text v2,
        (SELECT count(*) FROM "Locality" WHERE "catalogStatus"='LEGACY_PENDING')::text v1,
        (SELECT count(*) FROM "Locality" WHERE "legacyVisible" AND "catalogStatus"='LEGACY_PENDING')::text v1visible,
        (SELECT count(*) FROM "Locality" WHERE NOT "isActive")::text "inactiveLocalities",
        (SELECT count(*) FROM "Neighborhood")::text neighborhoods,
        (SELECT count(*) FROM "Neighborhood" WHERE NOT "isActive")::text "inactiveNeighborhoods",
        (SELECT count(*) FROM "SubNeighborhood")::text subneighborhoods,
        (SELECT count(*) FROM "GeoCatalogOperation")::text operations,
        (SELECT count(*) FROM "Property" WHERE "localityId" IS NOT NULL)::text "propertyLocalities",
        (SELECT count(*) FROM "Development" WHERE "localityId" IS NOT NULL)::text "developmentLocalities",
        (SELECT count(*) FROM "RentalContract" WHERE "propertyLocalityId" IS NOT NULL)::text "contractLocalities",
        (SELECT count(*) FROM "Locality" l LEFT JOIN "Department" d ON l."departmentId"=d.id WHERE l."departmentId" IS NOT NULL AND (d.id IS NULL OR d."provinceId"<>l."provinceId"))::text "invalidParents",
        (SELECT count(*) FROM "Neighborhood" n LEFT JOIN "Locality" l ON n."localityId"=l.id WHERE l.id IS NULL)::text "invalidNeighborhoodParents",
        (SELECT count(*) FROM "Property" p LEFT JOIN "Locality" l ON p."localityId"=l.id WHERE p."localityId" IS NOT NULL AND l.id IS NULL)::text "brokenPropertyLocalities",
        (SELECT count(*) FROM "Development" d LEFT JOIN "Locality" l ON d."localityId"=l.id WHERE d."localityId" IS NOT NULL AND l.id IS NULL)::text "brokenDevelopmentLocalities",
        (SELECT count(*) FROM "RentalContract" c LEFT JOIN "Locality" l ON c."propertyLocalityId"=l.id WHERE c."propertyLocalityId" IS NOT NULL AND l.id IS NULL)::text "brokenContractLocalities"`)
    ).rows[0];
    const expected: Record<string, string> = {
      localities: '33590',
      v2: '13214',
      v1: '20376',
      v1visible: '20376',
      inactiveLocalities: '0',
      neighborhoods: '10',
      inactiveNeighborhoods: '0',
      subneighborhoods: '0',
      operations: '0',
      invalidParents: '0',
      invalidNeighborhoodParents: '0',
      brokenPropertyLocalities: '0',
      brokenDevelopmentLocalities: '0',
      brokenContractLocalities: '0',
    };
    for (const [key, value] of Object.entries(expected))
      if (counts?.[key] !== value)
        throw new Error(
          `${key} postflight mismatch: expected ${value}, got ${counts?.[key]}`,
        );
    const caba = (
      await client.query<{
        barrios: string;
        palermo: string;
        belgrano: string;
        fingerprint: string;
      }>(`
      SELECT (SELECT count(*) FROM "Locality" l JOIN "Province" p ON p.id=l."provinceId" WHERE p."isoCode"='AR-C' AND l."catalogStatus"='V2_SELECTABLE')::text barrios,
        (SELECT count(*) FROM "Neighborhood" WHERE "localityId"='cmxsjapao09myk0us8q7euhwh')::text palermo,
        (SELECT count(*) FROM "Neighborhood" WHERE "localityId"='cmxsjaryp0eq6k0us35bl476m')::text belgrano,
        (SELECT md5(string_agg(l.id||':'||l.slug||':'||l."departmentId", '|' ORDER BY l.id)) FROM "Locality" l JOIN "Province" p ON p.id=l."provinceId" WHERE p."isoCode"='AR-C' AND l."catalogStatus"='V2_SELECTABLE') fingerprint`)
    ).rows[0];
    if (caba?.barrios !== '48' || caba.palermo !== '6' || caba.belgrano !== '4')
      throw new Error('CABA barrio IDs or zone counts changed');
    process.stdout.write(
      `${JSON.stringify({ identity, migrations: { total: migrations.total, geo: migrations.geo, checksum: migrations.checksum }, columns, counts, caba }, null, 2)}\n`,
    );
    await client.query('ROLLBACK');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
void postflight()
  .catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : 'Postflight failed'}\n`,
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
