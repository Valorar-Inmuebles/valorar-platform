import { createHash } from 'node:crypto';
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
  planGeorefLocalities,
  type OfficialLocality,
  type OfficialRecord,
  type UtaLocality,
  type ValorarLocality,
  type OfficialDepartment,
} from '../src/modules/geo/import-localities.plan';

const identityExpected = {
  project: 'square-lab-71259415',
  branch: 'br-hidden-mud-ach3itrr',
  endpoint: 'ep-super-glade-ac3ywgv7',
  database: 'neondb',
  schema: 'public',
};
const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex');
function options() {
  const args = process.argv.slice(2);
  const source = args.find((x) => x.startsWith('--source='));
  const uta = args.find((x) => x.startsWith('--uta='));
  const report = args.find((x) => x.startsWith('--report='));
  if (
    !source ||
    !uta ||
    args.some(
      (x) => x !== source && x !== uta && x !== report && x !== '--apply',
    ) ||
    args.filter((x) => x === '--apply').length > 1 ||
    (report && args.includes('--apply')) ||
    args.length !== 2 + Number(!!report) + Number(args.includes('--apply'))
  )
    throw new Error(
      'Usage: import-georef-localities --source=<existing Georef directory> --uta=<extracted UTA JSON> [--report=<worktree JSON> | --apply]',
    );
  return {
    source: resolve(source.slice(9)),
    uta: resolve(uta.slice(6)),
    report: report ? resolve(report.slice(9)) : null,
    apply: args.includes('--apply'),
  };
}
function sourceFile<T>(path: string, key: string, expected: number) {
  const bytes = readFileSync(path),
    obj = JSON.parse(bytes.toString('utf8')) as Record<string, unknown>;
  if (
    obj.cantidad !== expected ||
    obj.total !== expected ||
    !Array.isArray(obj[key]) ||
    obj[key].length !== expected
  )
    throw new Error(`Unexpected source file: ${path}`);
  return { rows: obj[key] as T[], bytes };
}
async function main() {
  const opt = options();
  const worktree = resolve(__dirname, '../../../');
  if (
    opt.report &&
    !opt.report.startsWith(`${worktree}/`) &&
    !opt.report.startsWith(`${worktree}\\`)
  )
    throw new Error('Report path must remain inside this worktree');
  const url = process.env.DATABASE_URL;
  const safety = validateDevelopmentDatabaseTarget({
    databaseUrl: url,
    databaseEnvironment: process.env.VALORAR_DATABASE_ENV,
    nodeEnvironment: process.env.NODE_ENV,
    baselineDatabaseUrl: process.env.GEO_BASELINE_DATABASE_URL,
  });
  if (
    !safety.ok ||
    !process.env.GEO_BASELINE_DATABASE_URL ||
    safety.target.host !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech'
  )
    throw new Error('Development target guard rejected connection');
  const provinces = sourceFile(
    resolve(opt.source, 'provincias.json'),
    'provincias',
    24,
  );
  const departments = sourceFile(
    resolve(opt.source, 'departamentos.json'),
    'departamentos',
    529,
  );
  const source = sourceFile<OfficialLocality>(
    resolve(opt.source, 'localidades.json'),
    'localidades',
    4028,
  );
  const snapshot = `sha256:${createHash('sha256').update(provinces.bytes).update(departments.bytes).digest('hex')}`;
  if (
    snapshot !==
      'sha256:48d60607036eb42468e3d681937c82b90d86a130254c2e3b035ccfa4de916020' ||
    hash(source.bytes) !==
      '1513bfeacbcffe535faa552a23e0af39935c97fc2a5dd7767a4a92621f105a74'
  )
    throw new Error('Georef files differ from audited GEO-07B.1/B.2 snapshots');
  const version = `sha256:${hash(source.bytes)}`;
  const utaBytes = readFileSync(opt.uta);
  const uta = JSON.parse(utaBytes.toString('utf8')) as {
    sourceSha256: string;
    rows: UtaLocality[];
  };
  if (
    uta.sourceSha256 !==
      'd8b2802121756c56e6f7f3502855e242db2e627327951b8ba4811e924b33d222' ||
    hash(utaBytes) !==
      '5dd89f0c25f293dd2cb74103df679eb95ea3a7b10c86f32b018f663dc325c1e6' ||
    uta.rows?.length !== 13521
  )
    throw new Error('Unexpected UTA projection');
  const pool = new Pool({
    connectionString: url,
    ...(opt.apply ? {} : { options: '-c default_transaction_read_only=on' }),
  });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    const identity = (
      await pool.query<{
        project: string;
        branch: string;
        endpoint: string;
        database: string;
        schema: string;
      }>(`
      SELECT current_setting('neon.project_id',true) project,current_setting('neon.branch_id',true) branch,
      current_setting('neon.endpoint_id',true) endpoint,current_database() database,current_schema() schema`)
    ).rows[0];
    if (
      Object.entries(identityExpected).some(
        ([k, v]) => identity[k as keyof typeof identity] !== v,
      )
    )
      throw new Error('Wrong Neon project/branch/endpoint/database/schema');
    await prisma.$transaction(
      async (tx) => {
        const migration = await tx.$queryRawUnsafe<Array<{ n: bigint }>>(
          `SELECT count(*)::bigint n FROM "_prisma_migrations" WHERE migration_name='202612170001_geographic_catalog_v2_operational' AND finished_at IS NOT NULL AND rolled_back_at IS NULL`,
        );
        if (opt.apply && migration[0].n !== 1n)
          throw new Error(
            'Operational V2 migration has not been applied; --apply forbidden',
          );
        const localities = await tx.$queryRawUnsafe<ValorarLocality[]>(`
        SELECT id,"provinceId","departmentId",name,slug,search,
          ${migration[0].n === 1n ? '"catalogStatus"::text' : "'LEGACY_PENDING'"} "catalogStatus" FROM "Locality" ORDER BY id`);
        if (localities.length < 20376)
          throw new Error('Missing original 20376 Locality rows');
        const parents = await tx.$queryRawUnsafe<OfficialDepartment[]>(`
        SELECT e."externalId",d.id,d."provinceId",p."isoCode" FROM "GeoExternalRecord" e
        JOIN "GeoCorrespondence" c ON c."externalRecordId"=e.id AND c."departmentId" IS NOT NULL AND c.status<>'REJECTED'
        JOIN "Department" d ON d.id=c."departmentId" JOIN "Province" p ON p.id=d."provinceId"
        WHERE e.source='GEOREF' AND e."objectType"='DEPARTMENT' AND e."datasetVersion"='${snapshot}' ORDER BY e."externalId"`);
        const records = await tx.$queryRawUnsafe<OfficialRecord[]>(`
        SELECT e.id,e."externalId",e."datasetVersion",coalesce(json_agg(json_build_object('localityId',c."localityId",'status',c.status,'relation',c.relation,
          'reviewerAuthorized',coalesce(u.role='SUPER_ADMIN' AND u."tenantId" IS NULL AND u."isActive",false),
          'reviewedAt',c."reviewedAt",'method',c.method,'evidence',c.evidence)) FILTER (WHERE c.id IS NOT NULL),'[]'::json) correspondences
        FROM "GeoExternalRecord" e LEFT JOIN "GeoCorrespondence" c ON c."externalRecordId"=e.id
        LEFT JOIN "User" u ON u.id=c."reviewedById"
        WHERE e.source='GEOREF' AND e."objectType"='LOCALITY' GROUP BY e.id ORDER BY e."externalId"`);
        const plan = planGeorefLocalities({
          source: source.rows,
          localities,
          departments: parents,
          records,
          uta: uta.rows,
          datasetVersion: version,
        });
        const byDepartment = new Map<
          string,
          {
            insert: number;
            promote: number;
            review: number;
            blocked: number;
            skip: number;
          }
        >();
        for (const a of plan.actions) {
          const k = a.source.departamento.id,
            counts = byDepartment.get(k) ?? {
              insert: 0,
              promote: 0,
              review: 0,
              blocked: 0,
              skip: 0,
            };
          counts[a.operation.toLowerCase() as keyof typeof counts]++;
          byDepartment.set(k, counts);
        }
        const byProvince = new Map<
          string,
          {
            insert: number;
            promote: number;
            review: number;
            blocked: number;
            skip: number;
          }
        >();
        for (const a of plan.actions) {
          const k = a.source.provincia.id,
            counts = byProvince.get(k) ?? {
              insert: 0,
              promote: 0,
              review: 0,
              blocked: 0,
              skip: 0,
            };
          counts[a.operation.toLowerCase() as keyof typeof counts]++;
          byProvince.set(k, counts);
        }
        const summary = {
          mode: opt.apply ? 'apply' : 'dry-run',
          identity,
          migrationApplied: migration[0].n === 1n,
          sources: {
            georefSnapshot: version,
            utaSha256: uta.sourceSha256,
            utaProjectionSha256: hash(utaBytes),
          },
          existing: {
            localities: localities.length,
            selectable: localities.filter(
              (l) => l.catalogStatus === 'V2_SELECTABLE',
            ).length,
            unassigned: localities.filter((l) => !l.departmentId).length,
          },
          counts: {
            insert: plan.actions.filter((a) => a.operation === 'INSERT').length,
            update: plan.actions.filter((a) => a.operation === 'PROMOTE')
              .length,
            skip: plan.actions.filter((a) => a.operation === 'SKIP').length,
            review: plan.actions.filter((a) => a.operation === 'REVIEW').length,
            blocked: plan.actions.filter((a) => a.operation === 'BLOCKED')
              .length,
            newExternalRecords: plan.actions.filter(
              (a) => !a.externalRecordExists && a.operation !== 'BLOCKED',
            ).length,
            utaHints: plan.actions.filter((a) => a.utaCodes.length > 0).length,
            selectableAfter:
              localities.filter((l) => l.catalogStatus === 'V2_SELECTABLE')
                .length +
              plan.actions.filter(
                (a) => a.operation === 'INSERT' || a.operation === 'PROMOTE',
              ).length,
          },
          byProvince: [...byProvince].sort(([a], [b]) => a.localeCompare(b)),
          byDepartment: [...byDepartment].sort(([a], [b]) =>
            a.localeCompare(b),
          ),
          priority: localities
            .filter((l) =>
              [
                'cmuec7qbo0apx5cusixr2kzrw',
                'cmuec7qhg0bc45cus9ndgwial',
                'cmuec7qhh0bfw5cusiys5lwbn',
                'cmuec7rgz0dr95cuseedjzcdy',
                'cmuec7rmk0dte5cusd2oulf8b',
                'cmuec7ry20eux5cusetgfeoga',
                'cmuec7s3q0fb35cuskfmjwqcb',
              ].includes(l.id),
            )
            .map((l) => ({
              id: l.id,
              name: l.name,
              status: l.catalogStatus,
              departmentId: l.departmentId,
            })),
          reviewReasons: [
            ...plan.actions
              .filter((a) => a.operation === 'REVIEW')
              .reduce(
                (acc, a) => acc.set(a.reason, (acc.get(a.reason) ?? 0) + 1),
                new Map<string, number>(),
              ),
          ]
            .map(([reason, count]) => ({ reason, count }))
            .sort((a, b) => a.reason.localeCompare(b.reason)),
          conflicts: plan.conflicts,
        };
        console.log(JSON.stringify(summary, null, 2));
        if (plan.conflicts.length)
          throw new Error(
            `Structural conflicts: ${plan.conflicts.length}; abort`,
          );
        if (opt.report) {
          const text = JSON.stringify(summary, null, 2) + '\n';
          if (existsSync(opt.report)) {
            if (readFileSync(opt.report, 'utf8') !== text)
              throw new Error('Existing report differs; never overwrite it');
          } else {
            mkdirSync(dirname(opt.report), { recursive: true });
            writeFileSync(opt.report, text, { flag: 'wx' });
          }
        }
        if (!opt.apply) return;
        for (const a of plan.actions) {
          if (a.operation === 'SKIP' || a.operation === 'BLOCKED') continue;
          if (a.operation === 'PROMOTE') {
            const result = await tx.locality.updateMany({
              where: {
                id: a.existingId!,
                provinceId: a.provinceId!,
                departmentId: a.departmentId!,
                catalogStatus: 'LEGACY_PENDING',
              },
              data: { catalogStatus: 'V2_SELECTABLE' },
            });
            if (result.count !== 1)
              throw new Error(
                `Promotion raced with another writer: ${a.source.id}`,
              );
            continue;
          }
          const record = a.externalRecordExists
            ? records.find((r) => r.externalId === a.source.id)
            : null;
          const external =
            record ??
            (await tx.geoExternalRecord.create({
              data: {
                source: 'GEOREF',
                objectType: 'LOCALITY',
                externalId: a.source.id,
                datasetVersion: version,
                originalName: a.source.nombre,
                originalClass: a.source.categoria,
                externalParentId: a.source.departamento.id,
                sourceReference:
                  'https://apis.datos.gob.ar/georef/api/v2.0/localidades.json',
                capturedAt: statSync(resolve(opt.source, 'localidades.json'))
                  .mtime,
              },
            }));
          if (a.operation !== 'INSERT') continue;
          const created = await tx.locality.create({
            data: {
              provinceId: a.provinceId!,
              departmentId: a.departmentId!,
              name: a.source.nombre,
              slug: a.slug!,
              search: a.search!,
              catalogStatus: 'V2_SELECTABLE',
              legacyVisible: false,
            },
          });
          await tx.geoCorrespondence.create({
            data: {
              externalRecordId: external.id,
              localityId: created.id,
              relation: 'IDENTITY',
              status: 'PENDING',
              method: 'OFFICIAL_SOURCE_CREATED',
              evidence: {
                georefLocalityId: a.source.id,
                georefDepartmentId: a.source.departamento.id,
                snapshot: version,
                utaCandidateCodes: a.utaCodes,
              },
            },
          });
        }
      },
      {
        isolationLevel: opt.apply
          ? Prisma.TransactionIsolationLevel.Serializable
          : Prisma.TransactionIsolationLevel.RepeatableRead,
        maxWait: 10000,
        timeout: 900000,
      },
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}
void main().catch((e) => {
  console.error(
    'Georef locality import aborted:',
    e instanceof Error ? e.message : String(e),
  );
  process.exitCode = 1;
});
