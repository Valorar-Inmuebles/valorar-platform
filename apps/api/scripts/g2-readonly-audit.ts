import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool, type QueryResultRow } from 'pg';
import { SEED_PROPERTY_FEATURES } from '../prisma/seed-features';

if (
  process.env.VALORAR_DATABASE_ENV !== 'development' ||
  process.env.NODE_ENV !== 'development' ||
  !process.env.DATABASE_URL
) {
  throw new Error('G2 audit requires the guarded Development wrapper.');
}

const migrationsDir = resolve(__dirname, '..', 'prisma', 'migrations');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function audit() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    let previous: Promise<void> = Promise.resolve();
    const query = <T extends QueryResultRow>(sql: string): Promise<T[]> => {
      const next = previous.then(() => client.query<T>(sql));
      previous = next.then(() => undefined);
      return next.then((result) => result.rows);
    };
    const [identity] = await query<{
      project: string;
      branch: string;
      endpoint: string;
      database: string;
      schema: string;
    }>(`
      SELECT current_setting('neon.project_id', true) AS project,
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
      throw new Error('G2 audit target identity mismatch.');
    }
    const propertyId = process.argv[2];
    if (propertyId && !/^[a-zA-Z0-9-]{1,100}$/.test(propertyId)) {
      throw new Error('Invalid property ID for read-only audit.');
    }
    const propertyAudit = propertyId
      ? {
          property: (
            await client.query<{
              id: string;
              tenantId: string;
              propertyType: string;
              subtypeId: string | null;
            }>(
              'SELECT id, "tenantId", "propertyType"::text, "subtypeId" FROM "Property" WHERE id = $1',
              [propertyId],
            )
          ).rows,
          assignments: (
            await client.query<{
              featureId: string;
              slug: string;
              value: string | null;
              createdAt: Date;
              updatedAt: Date;
            }>(
              'SELECT a."featureId", f.slug, a.value, a."createdAt", a."updatedAt" FROM "PropertyFeatureAssignment" a JOIN "PropertyFeature" f ON f.id = a."featureId" WHERE a."propertyId" = $1 ORDER BY f.slug',
              [propertyId],
            )
          ).rows,
        }
      : undefined;
    const [
      counts,
      relationSizes,
      features,
      assignments,
      tenantReferences,
      duplicates,
      migrations,
      enumValues,
      g2Tables,
    ] = await Promise.all([
      query<{
        properties: string;
        developments: string;
        typologies: string;
        tenants: string;
      }>(`
        SELECT (SELECT count(*) FROM "Property")::text AS properties,
               (SELECT count(*) FROM "Development")::text AS developments,
               (SELECT count(*) FROM "DevelopmentTypology")::text AS typologies,
               (SELECT count(*) FROM "Tenant")::text AS tenants`),
      query<{ version: string; propertyBytes: string; featureBytes: string }>(`
        SELECT current_setting('server_version') AS version,
               pg_total_relation_size('"Property"')::text AS "propertyBytes",
               pg_total_relation_size('"PropertyFeature"')::text AS "featureBytes"`),
      query<{
        id: string;
        slug: string;
        name: string;
        category: string;
        isActive: boolean;
        sortOrder: number;
      }>(`
        SELECT id, slug, name, category::text, "isActive", "sortOrder"
        FROM "PropertyFeature" ORDER BY slug, id`),
      query<{
        owner: string;
        count: string;
        tenants: string;
        nonNullValues: string;
        distinctValues: string;
        maxValueLength: number | null;
      }>(`
        SELECT 'Property' AS owner, count(*)::text, count(DISTINCT "tenantId")::text AS tenants,
          count("value")::text AS "nonNullValues", count(DISTINCT "value")::text AS "distinctValues",
          max(length("value")) AS "maxValueLength" FROM "PropertyFeatureAssignment"
        UNION ALL SELECT 'Development', count(*)::text, count(DISTINCT "tenantId")::text,
          count("value")::text, count(DISTINCT "value")::text, max(length("value"))
          FROM "DevelopmentFeatureAssignment"
        UNION ALL SELECT 'DevelopmentTypology', count(*)::text, count(DISTINCT "tenantId")::text,
          count("value")::text, count(DISTINCT "value")::text, max(length("value"))
          FROM "DevelopmentTypologyFeatureAssignment"`),
      query<{ owner: string; tenantId: string; count: string }>(`
        SELECT 'Property' AS owner, "tenantId", count(*)::text FROM "PropertyFeatureAssignment" GROUP BY "tenantId"
        UNION ALL SELECT 'Development', "tenantId", count(*)::text FROM "DevelopmentFeatureAssignment" GROUP BY "tenantId"
        UNION ALL SELECT 'DevelopmentTypology', "tenantId", count(*)::text FROM "DevelopmentTypologyFeatureAssignment" GROUP BY "tenantId"
        ORDER BY owner, "tenantId"`),
      query<{ finding: string; count: string }>(`
        SELECT 'duplicate_slug' AS finding, count(*)::text FROM (SELECT slug FROM "PropertyFeature" GROUP BY slug HAVING count(*)>1) s
        UNION ALL SELECT 'duplicate_property_assignment', count(*)::text FROM
          (SELECT "propertyId", "featureId" FROM "PropertyFeatureAssignment" GROUP BY 1,2 HAVING count(*)>1) s
        UNION ALL SELECT 'duplicate_development_assignment', count(*)::text FROM
          (SELECT "developmentId", "featureId" FROM "DevelopmentFeatureAssignment" GROUP BY 1,2 HAVING count(*)>1) s
        UNION ALL SELECT 'duplicate_typology_assignment', count(*)::text FROM
          (SELECT "typologyId", "featureId" FROM "DevelopmentTypologyFeatureAssignment" GROUP BY 1,2 HAVING count(*)>1) s
        UNION ALL SELECT 'property_tenant_mismatch', count(*)::text FROM "PropertyFeatureAssignment" a
          JOIN "Property" p ON p.id=a."propertyId" WHERE a."tenantId"<>p."tenantId"
        UNION ALL SELECT 'development_tenant_mismatch', count(*)::text FROM "DevelopmentFeatureAssignment" a
          JOIN "Development" d ON d.id=a."developmentId" WHERE a."tenantId"<>d."tenantId"
        UNION ALL SELECT 'typology_tenant_mismatch', count(*)::text FROM "DevelopmentTypologyFeatureAssignment" a
          JOIN "DevelopmentTypology" t ON t.id=a."typologyId"
          JOIN "Development" d ON d.id=t."developmentId" WHERE a."tenantId"<>d."tenantId"`),
      query<{
        migration_name: string;
        checksum: string;
        finished: boolean;
        rolledBack: boolean;
        log: boolean;
      }>(`
        SELECT migration_name, checksum, finished_at IS NOT NULL AS finished,
               rolled_back_at IS NOT NULL AS "rolledBack", logs IS NOT NULL AS log
        FROM "_prisma_migrations" ORDER BY migration_name`),
      query<{ propertyType: string }>(`
        SELECT enumlabel AS "propertyType" FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid
        WHERE t.typname='PropertyType' ORDER BY e.enumsortorder`),
      query<{ table_name: string }>(`
        SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN
        ('PropertyTypeCatalog','PropertySubtype','PropertySubtypeType','PropertyFeatureGroup',
         'PropertyFeatureOptionSet','PropertyFeatureSynonym','PropertyFeatureApplicability','PropertyCatalogChange')
        ORDER BY table_name`),
    ]);
    const localMigrations = readdirSync(migrationsDir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() &&
          existsSync(resolve(migrationsDir, entry.name, 'migration.sql')),
      )
      .map((entry) => entry.name)
      .sort();
    const applied = new Set(
      migrations
        .filter((row) => row.finished && !row.rolledBack)
        .map((row) => row.migration_name),
    );
    const checksumMismatches = migrations
      .filter((row) => {
        const file = resolve(
          migrationsDir,
          row.migration_name,
          'migration.sql',
        );
        return (
          !existsSync(file) ||
          createHash('sha256').update(readFileSync(file)).digest('hex') !==
            row.checksum
        );
      })
      .map((row) => row.migration_name);
    const lineEndingOnlyMismatches = migrations
      .filter((row) => {
        if (!checksumMismatches.includes(row.migration_name)) return false;
        const file = resolve(
          migrationsDir,
          row.migration_name,
          'migration.sql',
        );
        if (!existsSync(file)) return false;
        const lf = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
        return (
          createHash('sha256').update(lf).digest('hex') === row.checksum ||
          createHash('sha256')
            .update(lf.replace(/\n/g, '\r\n'))
            .digest('hex') === row.checksum
        );
      })
      .map((row) => row.migration_name);
    const expected = new Map(
      SEED_PROPERTY_FEATURES.map((item) => [item.slug, item.category]),
    );
    const observed = new Map(
      features.map((feature) => [feature.slug, feature]),
    );
    process.stdout.write(
      `${JSON.stringify(
        {
          identity,
          ...(propertyAudit ? { propertyAudit } : {}),
          counts: counts[0],
          relationSizes: relationSizes[0],
          features,
          featureComparison: {
            expected: expected.size,
            actual: features.length,
            missingSlugs: [...expected.keys()].filter(
              (slug) => !observed.has(slug),
            ),
            extraSlugs: features
              .filter((feature) => !expected.has(feature.slug))
              .map((feature) => feature.slug),
            categoryDrift: features
              .filter(
                (feature) =>
                  expected.has(feature.slug) &&
                  expected.get(feature.slug) !== feature.category,
              )
              .map((feature) => feature.slug),
          },
          assignments,
          tenantReferences,
          duplicates,
          enumValues,
          migrations: {
            local: localMigrations.length,
            applied: applied.size,
            failedOrIncomplete: migrations.filter(
              (row) => !row.finished && !row.rolledBack,
            ),
            pending: localMigrations.filter((name) => !applied.has(name)),
            unknownApplied: [...applied].filter(
              (name) => !localMigrations.includes(name),
            ),
            checksumMismatches,
            lineEndingOnlyMismatches,
          },
          g2Tables: g2Tables.map((row) => row.table_name),
        },
        null,
        2,
      )}\n`,
    );
    await client.query('ROLLBACK');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

void audit()
  .catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  })
  .finally(async () => pool.end());
