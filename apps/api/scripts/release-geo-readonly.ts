/** RELEASE-PRE: aggregate-only GEO evidence from the original guarded Development branch. */
import { Pool } from 'pg';

if (
  process.env.VALORAR_DATABASE_ENV !== 'development' ||
  process.env.NODE_ENV !== 'development' ||
  !process.env.DATABASE_URL
)
  throw new Error('Protected Development wrapper required.');

const target = new URL(process.env.DATABASE_URL);
if (
  target.hostname !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech' ||
  target.pathname !== '/neondb' ||
  target.hostname.includes('-pooler')
) {
  throw new Error('Original direct Development endpoint required.');
}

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
      }>(`SELECT current_setting('neon.project_id', true) project,
        current_setting('neon.branch_id', true) branch,
        current_setting('neon.endpoint_id', true) endpoint,
        current_database() database, current_schema() schema`);
      if (
        identity?.project !== 'square-lab-71259415' ||
        identity.branch !== 'br-hidden-mud-ach3itrr' ||
        identity.endpoint !== 'ep-super-glade-ac3ywgv7' ||
        identity.database !== 'neondb' ||
        identity.schema !== 'public'
      ) {
        throw new Error('Development identity mismatch.');
      }
      const {
        rows: [counts],
      } = await client.query<Record<string, string>>(`
        SELECT (SELECT count(*) FROM "Country")::text countries,
          (SELECT count(*) FROM "Province")::text provinces,
          (SELECT count(*) FROM "Department")::text departments,
          (SELECT count(*) FROM "Locality")::text localities,
          (SELECT count(*) FROM "Locality" WHERE "catalogStatus"='V2_SELECTABLE')::text v2,
          (SELECT count(*) FROM "Locality" WHERE "catalogStatus"='LEGACY_PENDING')::text legacy,
          (SELECT count(*) FROM "Neighborhood")::text neighborhoods,
          (SELECT count(*) FROM "SubNeighborhood")::text subneighborhoods,
          (SELECT count(*) FROM "GeoCatalogOperation")::text "catalogOperations",
          (SELECT count(*) FROM "Property" WHERE "localityId" IS NOT NULL)::text "propertyLocalities",
          (SELECT count(*) FROM "Development" WHERE "localityId" IS NOT NULL)::text "developmentLocalities"`);
      const {
        rows: [caba],
      } = await client.query<Record<string, string>>(`
        SELECT (SELECT count(*) FROM "Locality" l JOIN "Province" p ON p.id=l."provinceId"
            WHERE p."isoCode"='AR-C' AND l."catalogStatus"='V2_SELECTABLE')::text official,
          (SELECT md5(string_agg(l.id||':'||l.slug||':'||l."departmentId", '|' ORDER BY l.id))
            FROM "Locality" l JOIN "Province" p ON p.id=l."provinceId"
            WHERE p."isoCode"='AR-C' AND l."catalogStatus"='V2_SELECTABLE') fingerprint,
          (SELECT count(*) FROM "Neighborhood" WHERE "localityId"='cmxsjapao09myk0us8q7euhwh')::text "palermoZones",
          (SELECT count(*) FROM "Neighborhood" WHERE "localityId"='cmxsjaryp0eq6k0us35bl476m')::text "belgranoZones"`);
      const { rows: integrity } = await client.query<{
        finding: string;
        count: string;
      }>(`
        SELECT 'locality_parent' finding, count(*)::text FROM "Locality" l
          LEFT JOIN "Department" d ON d.id=l."departmentId"
          WHERE l."departmentId" IS NOT NULL AND (d.id IS NULL OR d."provinceId"<>l."provinceId")
        UNION ALL SELECT 'selectable_without_department', count(*)::text FROM "Locality"
          WHERE "catalogStatus"='V2_SELECTABLE' AND "departmentId" IS NULL
        UNION ALL SELECT 'neighborhood_parent', count(*)::text FROM "Neighborhood" n
          LEFT JOIN "Locality" l ON l.id=n."localityId" WHERE l.id IS NULL
        UNION ALL SELECT 'subneighborhood_parent', count(*)::text FROM "SubNeighborhood" s
          LEFT JOIN "Neighborhood" n ON n.id=s."neighborhoodId" WHERE n.id IS NULL
        UNION ALL SELECT 'property_location', count(*)::text FROM "Property" p
          LEFT JOIN "Locality" l ON l.id=p."localityId" WHERE p."localityId" IS NOT NULL
            AND (l.id IS NULL OR (p."provinceId" IS NOT NULL AND p."provinceId"<>l."provinceId"))
        UNION ALL SELECT 'development_location', count(*)::text FROM "Development" d
          LEFT JOIN "Locality" l ON l.id=d."localityId" WHERE d."localityId" IS NOT NULL
            AND (l.id IS NULL OR (d."provinceId" IS NOT NULL AND d."provinceId"<>l."provinceId"))`);
      const result = { identity, counts, caba, integrity };
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      if (
        caba?.official !== '48' ||
        caba.fingerprint !== 'c931ba2770b25d08e6d11a4736022c49' ||
        caba.palermoZones !== '6' ||
        caba.belgranoZones !== '4' ||
        integrity.some((row) => row.count !== '0')
      ) {
        throw new Error(
          'GEO integrity or official CABA fingerprint differs from approved baseline.',
        );
      }
      await client.query('ROLLBACK');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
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
