import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { createSearch } from '@repo/geo-text';
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';
import {
  planNeighborhoods,
  type PilotNeighborhood,
  type PilotParent,
  type ExistingExternal,
} from '../src/modules/geo/import-neighborhoods.plan';

const expected = {
  project: 'square-lab-71259415',
  branch: 'br-hidden-mud-ach3itrr',
  endpoint: 'ep-super-glade-ac3ywgv7',
  database: 'neondb',
  schema: 'public',
};
const args = process.argv.slice(2);
const source = args.find((a) => a.startsWith('--source='));
const report = args.find((a) => a.startsWith('--report='));
const apply = args.includes('--apply');
const approval = args.find((a) => a.startsWith('--approved-sha256='));
if (
  !source ||
  args.length !== 1 + Number(!!report) + Number(apply) + Number(!!approval) ||
  (report && apply) ||
  apply !== !!approval ||
  args.some(
    (a) => a !== source && a !== report && a !== approval && a !== '--apply',
  )
)
  throw new Error(
    'Usage: --source=<pilot JSON> [--report=<JSON> | --apply --approved-sha256=<reviewed digest>]',
  );

async function main() {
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
  const root = resolve(__dirname, '../../..');
  const sourcePath = resolve(source!.slice(9));
  const reportPath = report ? resolve(report.slice(9)) : null;
  const inWorktree = (path: string) =>
    path.startsWith(`${root}\\`) || path.startsWith(`${root}/`);
  if (!inWorktree(sourcePath) || (reportPath && !inWorktree(reportPath)))
    throw new Error(
      'Source and report must remain inside the current worktree',
    );
  const bytes = readFileSync(sourcePath);
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (apply && approval?.slice(18) !== digest)
    throw new Error(
      'Neighborhood snapshot differs from explicitly approved digest',
    );
  const snapshot = JSON.parse(bytes.toString('utf8')) as {
    capturedAt: string;
    rows: PilotNeighborhood[];
  };
  if (
    !Number.isFinite(Date.parse(snapshot.capturedAt)) ||
    !Array.isArray(snapshot.rows) ||
    !snapshot.rows.length ||
    snapshot.rows.length > 30000 ||
    snapshot.rows.some(
      (r) =>
        !r.name ||
        !r.parentUtaCode ||
        !r.source ||
        !r.objectType ||
        !r.externalId ||
        !r.datasetVersion ||
        !r.evidence,
    )
  )
    throw new Error('Invalid pilot snapshot');
  // A reviewed batch digest cannot by itself clear the public ODbL obligations.
  if (
    apply &&
    snapshot.rows.some(
      (r) =>
        r.source === 'OSM' ||
        r.license === 'ODbL-1.0' ||
        r.evidence?.osmPoint !== undefined,
    )
  )
    throw new Error(
      'OSM import disabled: attribution, derivative database release and licence compatibility gate pending',
    );
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ...(apply ? {} : { options: '-c default_transaction_read_only=on' }),
  });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    const identity = (
      await pool.query<
        Record<keyof typeof expected, string>
      >(`SELECT current_setting('neon.project_id',true) project,
      current_setting('neon.branch_id',true) branch,current_setting('neon.endpoint_id',true) endpoint,
      current_database() database,current_schema() schema`)
    ).rows[0];
    if (
      Object.entries(expected).some(
        ([key, value]) => identity[key as keyof typeof expected] !== value,
      )
    )
      throw new Error('Wrong Neon target');
    await prisma.$transaction(
      async (tx) => {
        const parents = await tx.$queryRaw<
          PilotParent[]
        >`SELECT l.id,l.name,d.name department,p.name province,
        e."externalId" "utaCode",l."catalogStatus"::text "catalogStatus"
        FROM "GeoExternalRecord" e JOIN "GeoCorrespondence" c ON c."externalRecordId"=e.id
        JOIN "Locality" l ON l.id=c."localityId" JOIN "Department" d ON d.id=l."departmentId"
        JOIN "Province" p ON p.id=l."provinceId"
        WHERE e.source='UTA' AND e."objectType"='LOCALITY' AND e."datasetVersion"=${'sha256:d8b2802121756c56e6f7f3502855e242db2e627327951b8ba4811e924b33d222'}
          AND c.relation='IDENTITY' AND c.status='PENDING'
          AND e."externalId" IN (${Prisma.join(snapshot.rows.map((r) => r.parentUtaCode))})`;
        const parentIds = [...new Set(parents.map((p) => p.id))];
        const neighborhoods = parentIds.length
          ? await tx.neighborhood.findMany({
              where: { localityId: { in: parentIds } },
              select: { id: true, localityId: true, name: true, slug: true },
            })
          : [];
        const externals = await tx.$queryRaw<
          ExistingExternal[]
        >`SELECT e.id,e.source,e."objectType",e."externalId",e."datasetVersion",
        coalesce(json_agg(json_build_object('neighborhoodId',c."neighborhoodId",'relation',c.relation,'status',c.status))
          FILTER (WHERE c.id IS NOT NULL),'[]'::json) targets FROM "GeoExternalRecord" e
        LEFT JOIN "GeoCorrespondence" c ON c."externalRecordId"=e.id
        WHERE e.source IN (${Prisma.join([...new Set(snapshot.rows.map((r) => r.source))])}) AND e."objectType" IN (${Prisma.join([...new Set(snapshot.rows.map((r) => r.objectType))])})
          AND e."externalId" IN (${Prisma.join([...new Set(snapshot.rows.map((r) => r.externalId))])})
        GROUP BY e.id`;
        const actions = planNeighborhoods({
          rows: snapshot.rows,
          parents,
          neighborhoods,
          externals,
        });
        const result = {
          mode: apply ? 'apply' : 'dry-run',
          identity,
          sourceSha256: digest,
          existingNeighborhoodsInPilotParents: neighborhoods.length,
          counts: {
            insert: actions.filter((a) => a.operation === 'INSERT').length,
            skip: actions.filter((a) => a.operation === 'SKIP').length,
            quarantine: actions.filter((a) => a.operation === 'QUARANTINE')
              .length,
          },
          byProvinceDepartment: [
            ...new Set(
              actions.map((a) => `${a.row.province}\u0000${a.row.department}`),
            ),
          ]
            .sort()
            .map((key) => {
              const [province, department] = key.split('\u0000');
              const group = actions.filter(
                (a) =>
                  a.row.province === province &&
                  a.row.department === department,
              );
              return {
                province,
                department,
                insert: group.filter((a) => a.operation === 'INSERT').length,
                skip: group.filter((a) => a.operation === 'SKIP').length,
                quarantine: group.filter((a) => a.operation === 'QUARANTINE')
                  .length,
              };
            }),
          actions: actions.map((a) => ({
            name: a.row.name,
            localityId: a.parentId,
            locality: a.row.locality,
            department: a.row.department,
            province: a.row.province,
            source: a.row.source,
            externalId: a.row.externalId,
            operation: a.operation,
            reason: a.reason,
          })),
        };
        if (reportPath)
          writeFileSync(reportPath, JSON.stringify(result, null, 2) + '\n', {
            flag: 'wx',
          });
        console.log(
          JSON.stringify(
            actions.length > 100
              ? { ...result, actions: `See report (${actions.length} actions)` }
              : result,
            null,
            2,
          ),
        );
        if (!apply) return;
        if (actions.some((a) => a.operation === 'QUARANTINE'))
          throw new Error('Quarantine present: apply aborted');
        const inserts = actions.filter((a) => a.operation === 'INSERT');
        for (let offset = 0; offset < inserts.length; offset += 250) {
          const batch = inserts.slice(offset, offset + 250);
          const created = await tx.neighborhood.createManyAndReturn({
            data: batch.map((a) => ({
              localityId: a.parentId!,
              name: a.row.name,
              slug: a.slug,
              search: createSearch(a.row.name),
            })),
            select: { id: true, localityId: true, slug: true },
          });
          const records = await tx.geoExternalRecord.createManyAndReturn({
            data: batch.map((a) => ({
              source: a.row.source,
              objectType: a.row.objectType,
              externalId: a.row.externalId,
              datasetVersion: a.row.datasetVersion,
              originalName: a.row.name,
              originalClass: 'NEIGHBORHOOD',
              externalParentId: a.row.parentUtaCode,
              sourceReference: a.row.sourceReference,
              license: a.row.license,
              capturedAt: new Date(snapshot.capturedAt),
            })),
            select: {
              id: true,
              source: true,
              objectType: true,
              externalId: true,
              datasetVersion: true,
            },
          });
          const byNeighborhood = new Map(
            created.map((n) => [`${n.localityId}:${n.slug}`, n.id]),
          );
          const byExternal = new Map(
            records.map((e) => [
              JSON.stringify([
                e.source,
                e.objectType,
                e.externalId,
                e.datasetVersion,
              ]),
              e.id,
            ]),
          );
          if (
            byNeighborhood.size !== batch.length ||
            byExternal.size !== batch.length
          )
            throw new Error(
              'Identity cardinality mismatch; transaction rollback',
            );
          await tx.geoCorrespondence.createMany({
            data: batch.map((a) => ({
              externalRecordId: byExternal.get(
                JSON.stringify([
                  a.row.source,
                  a.row.objectType,
                  a.row.externalId,
                  a.row.datasetVersion,
                ]),
              )!,
              neighborhoodId: byNeighborhood.get(`${a.parentId}:${a.slug}`)!,
              relation: 'IDENTITY',
              status: 'PENDING',
              method: 'PILOT_SOURCE_WITH_UTA_PARENT',
              evidence: a.row.evidence as Prisma.InputJsonValue,
            })),
          });
        }
      },
      {
        isolationLevel: apply
          ? Prisma.TransactionIsolationLevel.Serializable
          : Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: 300000,
      },
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}
main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
