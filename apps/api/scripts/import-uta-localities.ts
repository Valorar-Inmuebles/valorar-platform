import { createHash } from 'node:crypto';
import { createSearch } from '@repo/geo-text';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';
import {
  planUtaLocalities,
  type UtaParent,
  type UtaRecord,
  type UtaRow,
} from '../src/modules/geo/import-uta-localities.plan';
import type { ValorarLocality } from '../src/modules/geo/import-localities.plan';

const UTA_SHA =
  'd8b2802121756c56e6f7f3502855e242db2e627327951b8ba4811e924b33d222';
const PROJECTION_SHA =
  '570b514fcd4512f44076b7fc358afd195d4fb27a9be182983bdbca12b7597b46';
const DEPARTMENT_SHA =
  '48d60607036eb42468e3d681937c82b90d86a130254c2e3b035ccfa4de916020';
const expected = {
  project: 'square-lab-71259415',
  branch: 'br-hidden-mud-ach3itrr',
  endpoint: 'ep-super-glade-ac3ywgv7',
  database: 'neondb',
  schema: 'public',
};
const hash = (bytes: Buffer) =>
  createHash('sha256').update(bytes).digest('hex');

function options() {
  const args = process.argv.slice(2);
  const input = args.find((s) => s.startsWith('--source='));
  const georef = args.find((s) => s.startsWith('--georef='));
  const original = args.find((s) => s.startsWith('--workbook='));
  const report = args.find((s) => s.startsWith('--report='));
  if (
    !input ||
    !georef ||
    !original ||
    args.some(
      (s) =>
        s !== input &&
        s !== georef &&
        s !== original &&
        s !== report &&
        s !== '--apply',
    ) ||
    args.filter((s) => s === '--apply').length > 1 ||
    (report && args.includes('--apply')) ||
    args.length !== 3 + Number(!!report) + Number(args.includes('--apply'))
  )
    throw new Error(
      'Usage: import-uta-localities --source=<UTA projection> --workbook=<existing XLSX> --georef=<existing Georef directory> [--report=<worktree JSON> | --apply]',
    );
  const output = report ? resolve(report.slice(9)) : null;
  const root = resolve(__dirname, '../../..');
  if (
    output &&
    !output.startsWith(`${root}\\`) &&
    !output.startsWith(`${root}/`)
  )
    throw new Error('Report must remain inside worktree');
  return {
    source: resolve(input.slice(9)),
    workbook: resolve(original.slice(11)),
    georef: resolve(georef.slice(9)),
    report: output,
    apply: args.includes('--apply'),
  };
}

async function main() {
  const opt = options();
  const safety = validateDevelopmentDatabaseTarget({
    databaseUrl: process.env.DATABASE_URL,
    baselineDatabaseUrl: process.env.GEO_BASELINE_DATABASE_URL,
    databaseEnvironment: process.env.VALORAR_DATABASE_ENV,
    nodeEnvironment: process.env.NODE_ENV,
  });
  if (
    !safety.ok ||
    !process.env.GEO_BASELINE_DATABASE_URL ||
    safety.target.host !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech'
  )
    throw new Error('Development target guard rejected connection');
  const projection = readFileSync(opt.source);
  if (
    hash(projection) !== PROJECTION_SHA ||
    hash(readFileSync(opt.workbook)) !== UTA_SHA
  )
    throw new Error(
      'UTA projection or workbook differs from approved snapshot',
    );
  const workbook = JSON.parse(projection.toString('utf8')) as {
    sourceSha256: string;
    rows: UtaRow[];
  };
  if (
    workbook.sourceSha256 !== UTA_SHA ||
    workbook.rows?.length !== 13521 ||
    workbook.rows.some(
      (row) =>
        typeof row.latitude !== 'string' || typeof row.longitude !== 'string',
    )
  )
    throw new Error('Unexpected UTA workbook projection');
  const version = `sha256:${UTA_SHA}`;
  const provincesBytes = readFileSync(resolve(opt.georef, 'provincias.json'));
  const departmentsBytes = readFileSync(
    resolve(opt.georef, 'departamentos.json'),
  );
  const combined = createHash('sha256')
    .update(provincesBytes)
    .update(departmentsBytes)
    .digest('hex');
  if (combined !== DEPARTMENT_SHA)
    throw new Error('Georef parent snapshot changed');
  const provinces = JSON.parse(provincesBytes.toString('utf8')) as {
    provincias: Array<{ id: string; nombre: string }>;
  };
  const labels = new Map(provinces.provincias.map((p) => [p.id, p.nombre]));
  if (labels.size !== 24) throw new Error('Expected 24 Georef provinces');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ...(opt.apply ? {} : { options: '-c default_transaction_read_only=on' }),
  });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    const identity = (
      await pool.query<Record<keyof typeof expected, string>>(`SELECT
      current_setting('neon.project_id',true) project,current_setting('neon.branch_id',true) branch,
      current_setting('neon.endpoint_id',true) endpoint,current_database() database,current_schema() schema`)
    ).rows[0];
    if (
      Object.entries(expected).some(
        ([key, value]) => identity[key as keyof typeof expected] !== value,
      )
    )
      throw new Error('Wrong Neon project/branch/endpoint/database/schema');
    await prisma.$transaction(
      async (tx) => {
        const migration = await tx.$queryRaw<Array<{ n: bigint }>>`
        SELECT count(*)::bigint n FROM "_prisma_migrations"
        WHERE migration_name='202612170001_geographic_catalog_v2_operational'
        AND finished_at IS NOT NULL AND rolled_back_at IS NULL`;
        if (opt.apply && migration[0].n !== 1n)
          throw new Error(
            'Operational migration not applied; --apply forbidden',
          );
        const localities = await tx.$queryRawUnsafe<
          ValorarLocality[]
        >(`SELECT id,"provinceId","departmentId",name,slug,search,
        ${migration[0].n === 1n ? '"catalogStatus"::text' : "'LEGACY_PENDING'"} "catalogStatus" FROM "Locality" ORDER BY id`);
        if (localities.length < 20376)
          throw new Error('Legacy catalogue is incomplete');
        const parentRows = await tx.$queryRaw<
          Array<Omit<UtaParent, 'provinceName'>>
        >(Prisma.sql`
        SELECT e."externalId",d.id,d."provinceId",p."isoCode",e."originalName" "departmentName"
        FROM "GeoExternalRecord" e JOIN "GeoCorrespondence" c ON c."externalRecordId"=e.id
        AND c."departmentId" IS NOT NULL AND c.status<>'REJECTED'
        JOIN "Department" d ON d.id=c."departmentId" JOIN "Province" p ON p.id=d."provinceId"
        WHERE e.source='GEOREF' AND e."objectType"='DEPARTMENT'
        AND e."datasetVersion"=${`sha256:${combined}`} ORDER BY e."externalId"`);
        const parents: UtaParent[] = parentRows.map((p) => ({
          ...p,
          provinceName: labels.get(p.externalId.slice(0, 2)) ?? '',
        }));
        const records = await tx.$queryRaw<UtaRecord[]>(Prisma.sql`
        SELECT e."externalId",e."datasetVersion",
        coalesce(json_agg(json_build_object('localityId',c."localityId",'relation',c.relation,'status',c.status))
          FILTER (WHERE c.id IS NOT NULL),'[]'::json) correspondences
        FROM "GeoExternalRecord" e LEFT JOIN "GeoCorrespondence" c ON c."externalRecordId"=e.id
        WHERE e.source='UTA' AND e."objectType"='LOCALITY'
        GROUP BY e.id ORDER BY e."externalId"`);
        const plan = planUtaLocalities({
          rows: workbook.rows,
          parents,
          localities,
          records,
          datasetVersion: version,
        });
        const group = (field: 'province' | 'department') => {
          const map = new Map<
            string,
            { insert: number; skip: number; quarantine: number }
          >();
          if (field === 'department')
            for (const parent of parents)
              map.set(parent.externalId, { insert: 0, skip: 0, quarantine: 0 });
          for (const a of plan.actions) {
            const key =
              field === 'province'
                ? a.source.code2020.slice(0, 2)
                : (a.departmentCode ??
                  `UNLINKED:${a.source.code2020.slice(0, 5)}`);
            const counts = map.get(key) ?? {
              insert: 0,
              skip: 0,
              quarantine: 0,
            };
            counts[a.operation.toLowerCase() as keyof typeof counts]++;
            map.set(key, counts);
          }
          return [...map].sort(([a], [b]) => a.localeCompare(b));
        };
        const byReason = new Map<string, number>();
        for (const a of plan.actions.filter(
          (a) => a.operation === 'QUARANTINE',
        ))
          byReason.set(a.reason, (byReason.get(a.reason) ?? 0) + 1);
        const summary = {
          mode: opt.apply ? 'apply' : 'dry-run',
          identity,
          migrationApplied: migration[0].n === 1n,
          source: {
            rows: workbook.rows.length,
            workbookSha256: UTA_SHA,
            projectionSha256: hash(projection),
            georefParentsSha256: combined,
          },
          existing: {
            localities: localities.length,
            selectable: localities.filter(
              (l) => l.catalogStatus === 'V2_SELECTABLE',
            ).length,
          },
          counts: {
            insert: plan.actions.filter((a) => a.operation === 'INSERT').length,
            reuse: plan.actions.filter((a) => a.operation === 'SKIP').length,
            quarantine: plan.actions.filter((a) => a.operation === 'QUARANTINE')
              .length,
            selectableAfter:
              localities.filter((l) => l.catalogStatus === 'V2_SELECTABLE')
                .length +
              plan.actions.filter((a) => a.operation === 'INSERT').length,
          },
          quarantineReasons: [...byReason].sort(([a], [b]) =>
            a.localeCompare(b),
          ),
          byProvince: group('province'),
          byDepartment: group('department'),
          quarantine: plan.actions
            .filter((a) => a.operation === 'QUARANTINE')
            .map((a) => ({
              row: a.row,
              code: a.source.code2020,
              name: a.source.name,
              province: a.source.province,
              department: a.source.department,
              reason: a.reason,
            })),
          conflicts: plan.conflicts,
        };
        if (plan.conflicts.length)
          throw new Error(`Structural conflicts: ${plan.conflicts.join(', ')}`);
        if (opt.report) {
          const text = JSON.stringify(summary, null, 2) + '\n';
          if (existsSync(opt.report)) {
            if (readFileSync(opt.report, 'utf8') !== text)
              throw new Error('Existing report differs; refusing overwrite');
          } else {
            mkdirSync(dirname(opt.report), { recursive: true });
            writeFileSync(opt.report, text, { flag: 'wx' });
          }
        }
        console.log(
          JSON.stringify(
            {
              mode: summary.mode,
              identity: summary.identity,
              migrationApplied: summary.migrationApplied,
              source: summary.source,
              existing: summary.existing,
              counts: summary.counts,
              quarantineReasons: summary.quarantineReasons,
              byProvince: summary.byProvince,
              departments: {
                source: 529,
                withInsert: summary.byDepartment.filter(
                  ([, count]) => count.insert > 0,
                ).length,
                report: opt.report,
              },
              quarantine: {
                count: summary.quarantine.length,
                report: opt.report,
              },
            },
            null,
            2,
          ),
        );
        if (!opt.apply) return;
        const inserts = plan.actions.filter((a) => a.operation === 'INSERT');
        const capturedAt = statSync(opt.workbook).mtime;
        for (let offset = 0; offset < inserts.length; offset += 250) {
          const batch = inserts.slice(offset, offset + 250);
          const external = await tx.geoExternalRecord.createManyAndReturn({
            data: batch.map((a) => ({
              source: 'UTA',
              objectType: 'LOCALITY',
              externalId: a.source.code2020,
              datasetVersion: version,
              originalName: a.source.name,
              originalClass: 'UTA_LOCALITY',
              externalParentId: a.departmentCode!,
              sourceReference:
                'https://unidades-territoriales.obraspublicas.gob.ar/localities',
              capturedAt,
            })),
            select: { id: true, externalId: true },
          });
          const localitiesCreated = await tx.locality.createManyAndReturn({
            data: batch.map((a) => ({
              provinceId: a.provinceId!,
              departmentId: a.departmentId!,
              name: a.source.name,
              slug: a.slug!,
              search: createSearch(a.source.name),
              catalogStatus: 'V2_SELECTABLE',
              legacyVisible: false,
            })),
            select: { id: true, slug: true },
          });
          const byCode = new Map(external.map((r) => [r.externalId, r.id]));
          const bySlug = new Map(localitiesCreated.map((r) => [r.slug, r.id]));
          if (byCode.size !== batch.length || bySlug.size !== batch.length)
            throw new Error('Batch identity cardinality mismatch; rollback');
          await tx.geoCorrespondence.createMany({
            data: batch.map((a) => ({
              externalRecordId: byCode.get(a.source.code2020)!,
              localityId: bySlug.get(a.slug!)!,
              relation: 'IDENTITY',
              status: 'PENDING',
              method: 'UTA_SOURCE_CREATED_WITH_GEOREF_PARENT',
              evidence: {
                workbookSha256: UTA_SHA,
                row: a.row,
                code2020: a.source.code2020,
                code2010: a.source.code2010,
                province: a.source.province,
                department: a.source.department,
                municipality: a.source.municipality,
                latitude: a.source.latitude,
                longitude: a.source.longitude,
                parentRule: a.reason,
              },
            })),
          });
        }
      },
      {
        isolationLevel: opt.apply
          ? Prisma.TransactionIsolationLevel.Serializable
          : Prisma.TransactionIsolationLevel.RepeatableRead,
        maxWait: 10000,
        timeout: 1800000,
      },
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

void main().catch((error) => {
  console.error(
    'UTA locality import aborted:',
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
});
