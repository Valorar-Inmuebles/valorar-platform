/** Protected read-only inventory for the original Neon Development branch. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { Pool } from 'pg';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';

const api = resolve(__dirname, '..');
const env = resolve(api, '.env.development.local');
if (!existsSync(env)) throw new Error('Development environment required.');
const dev = parse(readFileSync(env));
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
  safety.target.host !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech'
)
  throw new Error('Original Development direct endpoint required.');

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
        throw new Error('Development identity mismatch.');
      const {
        rows: [integrity],
      } = await client.query<{ invalid: string }>(
        `SELECT count(*)::text AS invalid FROM "PropertyListing" l
          LEFT JOIN "Property" p ON p.id = l."propertyId"
          WHERE p.id IS NULL OR p."tenantId" IS DISTINCT FROM l."tenantId"`,
      );
      if (integrity.invalid !== '0')
        throw new Error(
          'Cross-tenant or orphan listing detected; abort snapshot.',
        );
      const { rows: listings } = await client.query<{
        id: string;
        tenantId: string;
        propertyId: string;
        listingType: string;
        status: string;
        publishedAt: string | null;
        closedAt: string | null;
        propertyActive: boolean;
        imageCount: string;
        coverCount: string;
        priceCount: string;
        primaryCount: string;
        visible: boolean;
      }>(`SELECT l.id, l."tenantId", l."propertyId", l."listingType"::text, l.status::text,
          l."publishedAt", l."closedAt", p."isActive" AS "propertyActive",
          (SELECT count(*)::text FROM "PropertyImage" i WHERE i."propertyId" = p.id AND i."tenantId" = p."tenantId") AS "imageCount",
          (SELECT count(*)::text FROM "PropertyImage" i WHERE i."propertyId" = p.id AND i."tenantId" = p."tenantId" AND i."isCover") AS "coverCount",
          (SELECT count(*)::text FROM "PropertyPrice" pr WHERE pr."listingId" = l.id AND pr."tenantId" = l."tenantId") AS "priceCount",
          (SELECT count(*)::text FROM "PropertyPrice" pr WHERE pr."listingId" = l.id AND pr."tenantId" = l."tenantId" AND pr."isPrimary") AS "primaryCount",
          (p."isActive" AND EXISTS (SELECT 1 FROM "PropertyImage" i WHERE i."propertyId" = p.id AND i."tenantId" = p."tenantId" AND i."isCover")
           AND (l.status IN ('RESERVED', 'CLOSED') OR (l.status = 'ACTIVE' AND EXISTS
             (SELECT 1 FROM "PropertyPrice" pr WHERE pr."listingId" = l.id AND pr."tenantId" = l."tenantId" AND pr."isPrimary")))) AS visible
        FROM "PropertyListing" l JOIN "Property" p ON p.id = l."propertyId" AND p."tenantId" = l."tenantId" ORDER BY l.id`);
      const { rows: prices } = await client.query<Record<string, unknown>>(
        'SELECT id, "tenantId", "listingId", amount::text, currency::text, "isPrimary", label, "createdAt", "updatedAt" FROM "PropertyPrice" ORDER BY id',
      );
      const { rows: columns } = await client.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'PropertyListing' AND column_name IN ('publicationEnabled', 'publicationDecidedAt')`,
      );
      let postflight: Record<string, unknown> | undefined;
      if (columns.length === 2) {
        const {
          rows: [state],
        } = await client.query<{
          enabled: string;
          mismatch: string;
          dated: string;
          visible: string;
        }>(
          `WITH visibility AS (
             SELECT l."publicationEnabled" AS enabled, l."publicationDecidedAt" AS decided,
               (p."isActive" AND EXISTS (SELECT 1 FROM "PropertyImage" i
                 WHERE i."propertyId" = p.id AND i."tenantId" = p."tenantId" AND i."isCover")
                AND (l.status IN ('RESERVED', 'CLOSED') OR (l.status = 'ACTIVE' AND EXISTS
                 (SELECT 1 FROM "PropertyPrice" pr WHERE pr."listingId" = l.id
                    AND pr."tenantId" = l."tenantId" AND pr."isPrimary")))) AS old_visible
             FROM "PropertyListing" l JOIN "Property" p ON p.id = l."propertyId" AND p."tenantId" = l."tenantId"
           ) SELECT count(*) FILTER (WHERE enabled)::text AS enabled,
             count(*) FILTER (WHERE enabled IS DISTINCT FROM old_visible)::text AS mismatch,
             count(*) FILTER (WHERE decided IS NOT NULL)::text AS dated,
             count(*) FILTER (WHERE enabled AND old_visible)::text AS visible FROM visibility`,
        );
        postflight = state;
        if (state.mismatch !== '0')
          throw new Error(
            'Postflight visibility mismatch; investigate before enabling writes.',
          );
      }
      const summary: Record<
        string,
        {
          count: number;
          visible: number;
          neverPublished: number;
          withoutPrice: number;
        }
      > = {};
      for (const listing of listings) {
        const key = `${listing.listingType}/${listing.status}`;
        const group = (summary[key] ??= {
          count: 0,
          visible: 0,
          neverPublished: 0,
          withoutPrice: 0,
        });
        group.count++;
        if (listing.visible) group.visible++;
        if (!listing.publishedAt) group.neverPublished++;
        if (listing.priceCount === '0') group.withoutPrice++;
      }
      const digest = (rows: unknown) =>
        createHash('sha256').update(JSON.stringify(rows)).digest('hex');
      process.stdout.write(
        `${JSON.stringify(
          {
            identity,
            totals: {
              listings: listings.length,
              prices: prices.length,
              visible: listings.filter((row) => row.visible).length,
              hidden: listings.filter((row) => !row.visible).length,
              pausedAmbiguous: listings.filter((row) => row.status === 'PAUSED')
                .length,
            },
            summary,
            postflight,
            checksums: { listings: digest(listings), prices: digest(prices) },
          },
          null,
          2,
        )}\n`,
      );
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
