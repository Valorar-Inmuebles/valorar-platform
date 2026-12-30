import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Client } from 'pg';
import {
  parseLocalidadesImportSql,
  parseProvinciasImportSql,
  readGeoImportSql,
} from '../prisma/seed-utils/parse-geo-import-sql';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';
import {
  GEOREF_PROVINCE_ISO,
  type GeorefProvince,
} from '../src/modules/geo/import-departments.plan';
import {
  reconcileLocalities,
  type CurrentLocality,
  type DepartmentRef,
  type Resolution,
  type SourceLocality,
  type VerifiedRef,
} from '../src/modules/geo/reconcile-localities.plan';

const IDENTITY = {
  project: 'square-lab-71259415',
  branch: 'br-hidden-mud-ach3itrr',
  endpoint: 'ep-super-glade-ac3ywgv7',
  database: 'neondb',
  schema: 'public',
};
const DEPARTMENT_SNAPSHOT =
  'sha256:48d60607036eb42468e3d681937c82b90d86a130254c2e3b035ccfa4de916020';
const RESOLUTIONS: Resolution[] = [
  'ACCREDITABLE_EVIDENCE',
  'CANDIDATE_UNIQUE',
  'MULTIPLE_CANDIDATES',
  'NO_MATCH',
  'COMMERCIAL_OWN_POSSIBLE',
  'TERRITORIAL_CONFLICT',
];
const digest = (data: Buffer | string) =>
  createHash('sha256').update(data).digest('hex');

function options() {
  const args = process.argv.slice(2);
  const source = args.find((x) => x.startsWith('--source='));
  const output = args.find((x) => x.startsWith('--output='));
  if (args.length !== 2 || !source || !output)
    throw new Error(
      'Usage: reconcile-georef-localities --source=<local Georef dir> --output=<new JSON path>',
    );
  const path = resolve(output.slice('--output='.length));
  const root = resolve(__dirname, '../../../');
  if (!path.startsWith(`${root}\\`) && !path.startsWith(`${root}/`))
    throw new Error('Output must be inside this worktree');
  return { source: resolve(source.slice('--source='.length)), output: path };
}

function readJson<T>(
  path: string,
  key: string,
  expected: number,
): { rows: T[]; hash: string; bytes: Buffer } {
  const bytes = readFileSync(path);
  const value = JSON.parse(bytes.toString('utf8')) as Record<string, unknown>;
  if (
    value.cantidad !== expected ||
    value.total !== expected ||
    !Array.isArray(value[key]) ||
    value[key].length !== expected
  )
    throw new Error(`Invalid source count: ${path}`);
  return { rows: value[key] as T[], hash: digest(bytes), bytes };
}

async function main() {
  const { source, output } = options();
  const url = process.env.DATABASE_URL;
  const guard = validateDevelopmentDatabaseTarget({
    databaseUrl: url,
    databaseEnvironment: process.env.VALORAR_DATABASE_ENV,
    nodeEnvironment: process.env.NODE_ENV,
    baselineDatabaseUrl: process.env.GEO_BASELINE_DATABASE_URL,
  });
  if (
    !guard.ok ||
    !process.env.GEO_BASELINE_DATABASE_URL ||
    guard.target.host !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech' ||
    guard.target.database !== 'neondb'
  )
    throw new Error('Development guard rejected target');
  const provinces = readJson<GeorefProvince>(
    resolve(source, 'provincias.json'),
    'provincias',
    24,
  );
  const departments = readJson<{ id: string; provincia: { id: string } }>(
    resolve(source, 'departamentos.json'),
    'departamentos',
    529,
  );
  const sourceLocalities = readJson<SourceLocality>(
    resolve(source, 'localidades.json'),
    'localidades',
    4028,
  );
  const snapshot = `sha256:${createHash('sha256').update(provinces.bytes).update(departments.bytes).digest('hex')}`;
  if (snapshot !== DEPARTMENT_SNAPSHOT)
    throw new Error(
      'Georef provinces/departments differ from imported snapshot',
    );
  const legacyProvincesSql = readGeoImportSql('provincias.sql');
  const legacyLocalitiesSql = readGeoImportSql('localidades.sql');
  const legacyIsoByKey = new Map(
    parseProvinciasImportSql(legacyProvincesSql)
      .filter((x) => x.active)
      .map((x) => [x.provinceKey, x.isoCode]),
  );
  if (legacyIsoByKey.size !== 24)
    throw new Error('Unexpected legacy province coverage');
  const legacyRows = parseLocalidadesImportSql(legacyLocalitiesSql);
  const client = new Client({
    connectionString: url,
    options: '-c default_transaction_read_only=on',
  });
  try {
    await client.connect();
    const identity = (
      await client.query<{
        project: string;
        branch: string;
        endpoint: string;
        database: string;
        schema: string;
      }>(`
      SELECT current_setting('neon.project_id',true) project,
        current_setting('neon.branch_id',true) branch,
        current_setting('neon.endpoint_id',true) endpoint,
        current_database() database, current_schema() schema`)
    ).rows[0];
    if (
      Object.entries(IDENTITY).some(
        ([key, value]) => identity[key as keyof typeof identity] !== value,
      )
    )
      throw new Error(
        'Unexpected Neon branch/project/endpoint/database/schema',
      );
    await client.query(
      'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY',
    );
    try {
      const localities = (
        await client.query<CurrentLocality>(`
        SELECT l.id,l.name,l.slug,l.search,l."postalCode",l."provinceId",p."isoCode" "provinceIso",l."departmentId",
          json_build_object('properties',coalesce(pr.n,0),'developments',coalesce(de.n,0),'contracts',coalesce(rc.n,0)) usage
        FROM "Locality" l JOIN "Province" p ON p.id=l."provinceId"
        LEFT JOIN (SELECT "localityId",count(*)::int n FROM "Property" WHERE "localityId" IS NOT NULL GROUP BY "localityId") pr ON pr."localityId"=l.id
        LEFT JOIN (SELECT "localityId",count(*)::int n FROM "Development" WHERE "localityId" IS NOT NULL GROUP BY "localityId") de ON de."localityId"=l.id
        LEFT JOIN (SELECT "propertyLocalityId",count(*)::int n FROM "RentalContract" WHERE "propertyLocalityId" IS NOT NULL GROUP BY "propertyLocalityId") rc ON rc."propertyLocalityId"=l.id
        ORDER BY l.id`)
      ).rows;
      if (localities.length !== 20376)
        throw new Error(
          `Unexpected Valorar locality count ${localities.length}`,
        );
      const refs = (
        await client.query<DepartmentRef & { georefProvinceId: string }>(
          `
        SELECT e."externalId" "sourceId",e."externalParentId" "georefProvinceId",d.id,d."provinceId"
        FROM "GeoExternalRecord" e JOIN "GeoCorrespondence" c ON c."externalRecordId"=e.id
        JOIN "Department" d ON d.id=c."departmentId"
        WHERE e.source='GEOREF' AND e."objectType"='DEPARTMENT' AND e."datasetVersion"=$1
        ORDER BY e."externalId"`,
          [snapshot],
        )
      ).rows;
      if (refs.length !== 529)
        throw new Error(
          `Expected 529 linked Georef departments; got ${refs.length}`,
        );
      const provinceIdByIso = new Map(
        localities.map((l) => [l.provinceIso, l.provinceId]),
      );
      for (const ref of refs) {
        const sourceDept = departments.rows.find((d) => d.id === ref.sourceId);
        if (
          !sourceDept ||
          ref.georefProvinceId !== sourceDept.provincia.id ||
          provinceIdByIso.get(GEOREF_PROVINCE_ISO[ref.georefProvinceId]) !==
            ref.provinceId
        )
          throw new Error(
            `Department source/territory mismatch for ${ref.sourceId}`,
          );
      }
      const verified = (
        await client.query<VerifiedRef>(`
        SELECT c."localityId",e."externalId" "sourceId",c."reviewedById",c."reviewedAt"::text "reviewedAt",c.method,c.evidence,
          (u.role='SUPER_ADMIN' AND u."tenantId" IS NULL AND u."isActive") "reviewedAuthorized"
        FROM "GeoCorrespondence" c JOIN "GeoExternalRecord" e ON e.id=c."externalRecordId"
        LEFT JOIN "User" u ON u.id=c."reviewedById"
        WHERE c.status='VERIFIED' AND c.relation='IDENTITY' AND c."localityId" IS NOT NULL
          AND e.source='GEOREF' AND e."objectType"='LOCALITY'`)
      ).rows;
      const { decisions, searchCollisions } = reconcileLocalities({
        localities,
        sourceProvinces: provinces.rows,
        sourceLocalities: sourceLocalities.rows,
        departments: refs,
        legacyRows,
        legacyProvinceIsoByKey: legacyIsoByKey,
        verifiedRefs: verified,
      });
      const counts = Object.fromEntries(
        RESOLUTIONS.map((r) => [
          r,
          decisions.filter((x) => x.resolution === r).length,
        ]),
      );
      const perProvince = provinces.rows
        .map((p) => ({
          georefId: p.id,
          isoCode: p.iso_id,
          valorarProvinceId: provinceIdByIso.get(p.iso_id) ?? null,
          total: decisions.filter((x) => x.isoCode === p.iso_id).length,
          counts: Object.fromEntries(
            RESOLUTIONS.map((r) => [
              r,
              decisions.filter(
                (x) => x.isoCode === p.iso_id && x.resolution === r,
              ).length,
            ]),
          ),
        }))
        .sort((a, b) => a.georefId.localeCompare(b.georefId));
      const priority = decisions.filter((x) => x.priority === 'REFERENCED');
      const cases = {
        referenced: priority.map((x) => x.localityId),
        caba: decisions
          .filter((x) => x.isoCode === 'AR-C')
          .map((x) => x.localityId),
        lanus: decisions
          .filter((x) => x.isoCode === 'AR-B' && /lan[uú]s/i.test(x.name))
          .map((x) => x.localityId),
        tigreNordelta: decisions
          .filter(
            (x) => x.isoCode === 'AR-B' && /^(tigre|nordelta)$/i.test(x.name),
          )
          .map((x) => x.localityId),
        searchCollisions,
      };
      const plan = {
        gate: 'GEO-07B.2',
        mode: 'READ_ONLY',
        identity,
        sources: {
          georef: {
            provincesSha256: provinces.hash,
            departmentsSha256: departments.hash,
            localitiesSha256: sourceLocalities.hash,
            departmentSnapshot: snapshot,
          },
          legacy: {
            provincesSha256: digest(legacyProvincesSql),
            localitiesSha256: digest(legacyLocalitiesSql),
            rows: legacyRows.length,
          },
          catalogSha256: digest(JSON.stringify(localities)),
          departmentLinksSha256: digest(JSON.stringify(refs)),
        },
        policy:
          'No name-only verification; only pre-existing authorized verified references can be eligible for assignment',
        statistics: {
          total: decisions.length,
          counts,
          eligibleForAssignment: decisions.filter(
            (x) => x.eligibleForAssignment,
          ).length,
          referenced: priority.length,
          caba: cases.caba.length,
          searchCollisionGroups: searchCollisions.length,
          perProvince,
        },
        cases,
        decisions,
      };
      const text = `${JSON.stringify(plan, null, 2)}\n`;
      if (existsSync(output)) {
        if (readFileSync(output, 'utf8') !== text)
          throw new Error(`Output exists with different content: ${output}`);
      } else {
        mkdirSync(dirname(output), { recursive: true });
        writeFileSync(output, text, { flag: 'wx' });
      }
      console.log(
        JSON.stringify(
          {
            output,
            sha256: digest(text),
            statistics: plan.statistics,
            priority: priority.map((x) => ({
              id: x.localityId,
              name: x.name,
              resolution: x.resolution,
              properties: x.usage.properties,
              contracts: x.usage.contracts,
            })),
            special: {
              lanus: cases.lanus,
              tigreNordelta: cases.tigreNordelta,
              searchCollisions: cases.searchCollisions,
            },
          },
          null,
          2,
        ),
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  } finally {
    await client.end();
  }
}
void main().catch((e) => {
  console.error(
    'Locality reconciliation aborted:',
    e instanceof Error ? e.message : String(e),
  );
  process.exitCode = 1;
});
