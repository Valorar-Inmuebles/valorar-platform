import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Pool } from 'pg';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';

const expected = {
  project: 'square-lab-71259415',
  branch: 'br-hidden-mud-ach3itrr',
  endpoint: 'ep-super-glade-ac3ywgv7',
  database: 'neondb',
  schema: 'public',
};
const migrationName = '202612170001_geographic_catalog_v2_operational';
type Phase = 'baseline' | 'after-migration' | 'after-import';
type Snapshot = {
  identity: typeof expected;
  migration: { applied: number; failed: number; operational: number };
  counts: Record<string, number>;
  totalLocalities: number;
  fingerprints: Record<string, string>;
  legacy: { count: number; visible: number; selectable: number };
  uta: {
    external: number;
    links: number;
    selectable: number;
    orphans: number;
    invalidParents: number;
    exposedV1: number;
  };
};

function args() {
  const raw = process.argv.slice(2);
  const phaseArg = raw.find((a) => a.startsWith('--phase='));
  const outputArg = raw.find((a) => a.startsWith('--output='));
  const baselineArg = raw.find((a) => a.startsWith('--baseline='));
  const phase = phaseArg?.slice(8) as Phase | undefined;
  if (
    !phase ||
    !['baseline', 'after-migration', 'after-import'].includes(phase) ||
    !outputArg ||
    raw.some((a) => a !== phaseArg && a !== outputArg && a !== baselineArg) ||
    raw.length !== (phase === 'baseline' ? 2 : 3) ||
    (phase === 'baseline' ? !!baselineArg : !baselineArg)
  )
    throw new Error(
      'Usage: audit-uta-application --phase=baseline|after-migration|after-import --output=<worktree JSON> [--baseline=<baseline JSON>]',
    );
  const root = resolve(__dirname, '../../..');
  const within = (path: string) => {
    const full = resolve(path);
    if (!full.startsWith(`${root}\\`) && !full.startsWith(`${root}/`))
      throw new Error('Audit paths must remain inside worktree');
    return full;
  };
  return {
    phase,
    output: within(outputArg.slice(9)),
    baseline: baselineArg ? within(baselineArg.slice(11)) : null,
  };
}

async function main() {
  const opt = args();
  const safety = validateDevelopmentDatabaseTarget({
    databaseUrl: process.env.DATABASE_URL,
    databaseEnvironment: process.env.VALORAR_DATABASE_ENV,
    nodeEnvironment: process.env.NODE_ENV,
    baselineDatabaseUrl: process.env.GEO_BASELINE_DATABASE_URL,
  });
  if (
    !safety.ok ||
    !process.env.GEO_BASELINE_DATABASE_URL ||
    safety.target.host !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech'
  )
    throw new Error('Development database target rejected');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    options: '-c default_transaction_read_only=on',
  });
  const connection = await pool.connect();
  try {
    await connection.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const identity = (
      await connection.query<typeof expected>(`SELECT
      current_setting('neon.project_id',true) project,current_setting('neon.branch_id',true) branch,
      current_setting('neon.endpoint_id',true) endpoint,current_database() database,current_schema() schema`)
    ).rows[0];
    if (
      Object.entries(expected).some(
        ([key, value]) => identity[key as keyof typeof expected] !== value,
      )
    )
      throw new Error('Unexpected Neon identity');
    const migration = (
      await connection.query<{
        applied: string;
        failed: string;
        operational: string;
      }>(
        `
      SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::text applied,
        count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)::text failed,
        count(*) FILTER (WHERE migration_name=$1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL)::text operational
      FROM "_prisma_migrations"`,
        [migrationName],
      )
    ).rows[0];
    const migrationCounts = Object.fromEntries(
      Object.entries(migration).map(([k, v]) => [k, Number(v)]),
    ) as Snapshot['migration'];
    const checksums = (
      await connection.query<{ migration_name: string; checksum: string }>(
        `
      SELECT migration_name,checksum FROM "_prisma_migrations"
      WHERE migration_name IN ($1,$2) AND finished_at IS NOT NULL AND rolled_back_at IS NULL`,
        [migrationName, '202612160001_geographic_catalog_v2_foundation'],
      )
    ).rows;
    const appliedChecksums = new Map(
      checksums.map((row) => [row.migration_name, row.checksum]),
    );
    if (
      appliedChecksums.get('202612160001_geographic_catalog_v2_foundation') !==
        '980b321e4d52026ea1ad0bf12705438f31874d37ad009da733b3020d911700a9' ||
      (migrationCounts.operational === 1 &&
        appliedChecksums.get(migrationName) !==
          'fea5fa400fc4aae308249592fbb1be3ea30414673aa4321a30f18da21fbf5b31')
    )
      throw new Error('Applied migration checksum differs from approved SQL');
    const column = (
      await connection.query<{ count: string }>(`
      SELECT count(*)::text count FROM information_schema.columns WHERE table_schema='public' AND table_name='Locality' AND column_name='legacyVisible'`)
    ).rows[0];
    const visibleColumn = column.count === '1';
    const tables = [
      'Country',
      'Province',
      'Department',
      'Locality',
      'Neighborhood',
      'SubNeighborhood',
      'Property',
      'Development',
      'RentalContract',
    ];
    const counts: Record<string, number> = {},
      fingerprints: Record<string, string> = {};
    for (const table of tables) {
      // Only fixed table names. Hash row text locally; no business data is logged.
      const clause =
        table === 'Locality' && visibleColumn
          ? 'WHERE "legacyVisible"=true'
          : '';
      const rows = (
        await connection.query<{ id: string; content: string }>(`
        SELECT id,to_jsonb(t)::text content FROM "${table}" t ${clause} ORDER BY id`)
      ).rows;
      counts[table] = rows.length;
      const digest = createHash('sha256');
      if (table !== 'Locality')
        for (const row of rows) digest.update(`${row.id}\0${row.content}\n`);
      fingerprints[table] = digest.digest('hex');
    }
    // The canonical PostgreSQL JSONB key ordering differs from JS serialization, so
    // compare pre/post using a stable projected legacy fingerprint instead of the raw one.
    const geoRows = (
      await connection.query<{
        id: string;
        provinceId: string;
        departmentId: string | null;
        name: string;
        slug: string;
        search: string;
        postalCode: string | null;
      }>(`
      SELECT id,"provinceId","departmentId",name,slug,search,"postalCode" FROM "Locality"
      ${visibleColumn ? 'WHERE "legacyVisible"=true' : ''} ORDER BY id`)
    ).rows;
    const stable = createHash('sha256');
    for (const row of geoRows)
      stable.update(
        `${JSON.stringify([row.id, row.provinceId, row.departmentId, row.name, row.slug, row.search, row.postalCode])}\n`,
      );
    fingerprints.Locality = stable.digest('hex');
    const legacy = visibleColumn
      ? (
          await connection.query<{
            count: string;
            visible: string;
            selectable: string;
          }>(`
      SELECT count(*) FILTER (WHERE "legacyVisible")::text count,
        count(*) FILTER (WHERE "legacyVisible")::text visible,
        count(*) FILTER (WHERE "legacyVisible" AND "catalogStatus"='V2_SELECTABLE')::text selectable
      FROM "Locality"`)
        ).rows[0]
      : {
          count: String(geoRows.length),
          visible: String(geoRows.length),
          selectable: '0',
        };
    const totalLocalities = Number(
      (
        await connection.query<{ count: string }>(
          `SELECT count(*)::text count FROM "Locality"`,
        )
      ).rows[0].count,
    );
    const utaRow = visibleColumn
      ? (
          await connection.query<{
            external: string;
            links: string;
            selectable: string;
            orphans: string;
            invalidParents: string;
            exposedV1: string;
          }>(`
      SELECT count(DISTINCT e.id)::text external,
        count(c.id)::text links,
        count(c.id) FILTER (WHERE l."catalogStatus"::text='V2_SELECTABLE')::text selectable,
        count(c.id) FILTER (WHERE l.id IS NULL)::text orphans,
        count(c.id) FILTER (WHERE d.id IS NULL OR d."provinceId" <> l."provinceId" OR d.id <> l."departmentId")::text "invalidParents",
        count(c.id) FILTER (WHERE l."legacyVisible"=true)::text "exposedV1"
      FROM "GeoExternalRecord" e LEFT JOIN "GeoCorrespondence" c ON c."externalRecordId"=e.id
      LEFT JOIN "Locality" l ON l.id=c."localityId" LEFT JOIN "Department" d ON d.id=l."departmentId"
      WHERE e.source='UTA' AND e."objectType"='LOCALITY'`)
        ).rows[0]
      : null;
    const uta = utaRow
      ? (Object.fromEntries(
          Object.entries(utaRow).map(([k, v]) => [k, Number(v)]),
        ) as Snapshot['uta'])
      : {
          external: 0,
          links: 0,
          selectable: 0,
          orphans: 0,
          invalidParents: 0,
          exposedV1: 0,
        };
    if (opt.phase === 'after-import') {
      const orphan = (
        await connection.query<{ count: string }>(`
        SELECT (
          (SELECT count(*) FROM "Property" p LEFT JOIN "Locality" l ON l.id=p."localityId"
            WHERE p."localityId" IS NOT NULL AND l.id IS NULL) +
          (SELECT count(*) FROM "Development" d LEFT JOIN "Locality" l ON l.id=d."localityId"
            WHERE d."localityId" IS NOT NULL AND l.id IS NULL) +
          (SELECT count(*) FROM "RentalContract" r LEFT JOIN "Locality" l ON l.id=r."propertyLocalityId"
            WHERE r."propertyLocalityId" IS NOT NULL AND l.id IS NULL) +
          (SELECT count(*) FROM "Locality" l LEFT JOIN "Province" p ON p.id=l."provinceId"
            LEFT JOIN "Department" d ON d.id=l."departmentId"
            WHERE p.id IS NULL OR (l."departmentId" IS NOT NULL AND (d.id IS NULL OR d."provinceId"<>l."provinceId")))
        )::text count`)
      ).rows[0];
      if (orphan.count !== '0')
        throw new Error(`Geographic reference orphan count: ${orphan.count}`);
    }
    const snapshot: Snapshot = {
      identity,
      migration: migrationCounts,
      counts,
      totalLocalities,
      fingerprints,
      legacy: Object.fromEntries(
        Object.entries(legacy).map(([k, v]) => [k, Number(v)]),
      ) as Snapshot['legacy'],
      uta,
    };
    await connection.query('COMMIT');
    if (opt.phase === 'baseline') {
      if (
        migrationCounts.applied !== 42 ||
        migrationCounts.failed ||
        migrationCounts.operational ||
        counts.Province !== 24 ||
        counts.Department !== 529 ||
        totalLocalities !== 20376 ||
        uta.external !== 0
      )
        throw new Error('Preflight differs from approved gate');
    } else {
      const original = JSON.parse(
        readFileSync(opt.baseline!, 'utf8'),
      ) as Snapshot;
      if (
        Object.entries(original.fingerprints).some(
          ([table, digest]) => snapshot.fingerprints[table] !== digest,
        ) ||
        Object.entries(original.counts).some(
          ([table, count]) => snapshot.counts[table] !== count,
        ) ||
        migrationCounts.applied !== 43 ||
        migrationCounts.operational !== 1 ||
        migrationCounts.failed ||
        snapshot.legacy.count !== 20376 ||
        snapshot.legacy.visible !== 20376 ||
        snapshot.legacy.selectable !== 0 ||
        counts.Province !== 24 ||
        counts.Department !== 529 ||
        (opt.phase === 'after-migration' &&
          (totalLocalities !== 20376 ||
            uta.external !== 0 ||
            uta.links !== 0)) ||
        (opt.phase === 'after-import' &&
          (uta.external !== 13214 ||
            uta.links !== 13214 ||
            uta.selectable !== 13214 ||
            uta.orphans ||
            uta.invalidParents ||
            uta.exposedV1 ||
            totalLocalities !== 33590))
      )
        throw new Error('Postflight differs from approved baseline');
    }
    const text =
      JSON.stringify({ phase: opt.phase, ...snapshot }, null, 2) + '\n';
    if (existsSync(opt.output)) {
      if (readFileSync(opt.output, 'utf8') !== text)
        throw new Error('Existing audit differs; refusing overwrite');
    } else {
      mkdirSync(dirname(opt.output), { recursive: true });
      writeFileSync(opt.output, text, { flag: 'wx' });
    }
    console.log(
      JSON.stringify(
        {
          phase: opt.phase,
          counts: snapshot.counts,
          totalLocalities,
          legacy: snapshot.legacy,
          uta: snapshot.uta,
          migration: snapshot.migration,
          report: opt.output,
        },
        null,
        2,
      ),
    );
  } finally {
    connection.release();
    await pool.end();
  }
}
void main().catch((e) => {
  console.error(
    'UTA application audit aborted:',
    e instanceof Error ? e.message : String(e),
  );
  process.exitCode = 1;
});
