import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';
import {
  planGeorefDepartments,
  type GeorefDepartment,
  type GeorefProvince,
} from '../src/modules/geo/import-departments.plan';

const EXPECTED = {
  project: 'square-lab-71259415',
  branch: 'br-hidden-mud-ach3itrr',
  endpoint: 'ep-super-glade-ac3ywgv7',
  database: 'neondb',
  schema: 'public',
};
const SOURCE_URL = 'https://apis.datos.gob.ar/georef/api/v2.0/';

function args(): { source: string; apply: boolean } {
  const values = process.argv.slice(2);
  const sourceArg = values.find((x) => x.startsWith('--source='));
  if (
    !sourceArg ||
    values.some((x) => x !== sourceArg && x !== '--apply') ||
    values.filter((x) => x === '--apply').length > 1 ||
    values.filter((x) => x.startsWith('--source=')).length !== 1
  ) {
    throw new Error(
      'Usage: import-georef-departments --source=<local Georef directory> [--apply]',
    );
  }
  return {
    source: resolve(sourceArg.slice('--source='.length)),
    apply: values.includes('--apply'),
  };
}

function readSource<T>(
  directory: string,
  file: string,
  key: string,
  count: number,
) {
  const path = resolve(directory, file);
  const bytes = readFileSync(path);
  const parsed = JSON.parse(bytes.toString('utf8')) as Record<string, unknown>;
  if (
    parsed.cantidad !== count ||
    parsed.total !== count ||
    !Array.isArray(parsed[key]) ||
    parsed[key].length !== count
  ) {
    throw new Error(`Unexpected ${file} record count: expected ${count}`);
  }
  return { rows: parsed[key] as T[], bytes, capturedAt: statSync(path).mtime };
}

async function main() {
  const { source, apply } = args();
  // The protected development wrapper supplies these; never accept a CLI URL.
  const url = process.env.DATABASE_URL;
  const safety = validateDevelopmentDatabaseTarget({
    databaseUrl: url,
    databaseEnvironment: process.env.VALORAR_DATABASE_ENV,
    nodeEnvironment: process.env.NODE_ENV,
    baselineDatabaseUrl: process.env.GEO_BASELINE_DATABASE_URL,
  });
  if (
    !safety.ok ||
    safety.target.endpoint !== EXPECTED.endpoint ||
    safety.target.database !== EXPECTED.database ||
    safety.target.host !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech' ||
    !process.env.GEO_BASELINE_DATABASE_URL
  ) {
    throw new Error('Development database identity guard rejected the target');
  }
  const sourceProvinces = readSource<GeorefProvince>(
    source,
    'provincias.json',
    'provincias',
    24,
  );
  const sourceDepartments = readSource<GeorefDepartment>(
    source,
    'departamentos.json',
    'departamentos',
    529,
  );
  const datasetVersion = `sha256:${createHash('sha256').update(sourceProvinces.bytes).update(sourceDepartments.bytes).digest('hex')}`;
  const pool = new Pool({
    connectionString: url,
    ...(apply ? {} : { options: '-c default_transaction_read_only=on' }),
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
      }>(`SELECT current_setting('neon.project_id',true) project,
      current_setting('neon.branch_id',true) branch,
      current_setting('neon.endpoint_id',true) endpoint,
      current_database() database, current_schema() schema`)
    ).rows[0];
    if (
      Object.entries(EXPECTED).some(
        ([key, value]) => identity[key as keyof typeof identity] !== value,
      )
    ) {
      throw new Error(
        'Connected Neon project/branch/endpoint/database/schema differs from approved development',
      );
    }
    console.log('target', JSON.stringify(identity));
    console.log(
      'source',
      JSON.stringify({
        directory: source,
        datasetVersion,
        provinces: sourceProvinces.rows.length,
        departments: sourceDepartments.rows.length,
      }),
    );

    await prisma.$transaction(
      async (tx) => {
        const countries = await tx.country.findMany({
          where: { iso2: 'AR' },
          select: { id: true },
        });
        if (countries.length !== 1)
          throw new Error('Exactly one AR country required');
        const [provinces, departments, externalRecords] = await Promise.all([
          tx.province.findMany({
            where: { countryId: countries[0].id },
            select: { id: true, countryId: true, isoCode: true, name: true },
          }),
          tx.department.findMany({
            select: {
              id: true,
              provinceId: true,
              name: true,
              slug: true,
              search: true,
              kind: true,
            },
          }),
          tx.geoExternalRecord.findMany({
            where: {
              source: 'GEOREF',
              objectType: { in: ['PROVINCE', 'DEPARTMENT'] },
            },
            select: {
              id: true,
              objectType: true,
              externalId: true,
              datasetVersion: true,
              correspondences: {
                select: { provinceId: true, departmentId: true, status: true },
              },
            },
          }),
        ]);
        const plan = planGeorefDepartments({
          sourceProvinces: sourceProvinces.rows,
          sourceDepartments: sourceDepartments.rows,
          countryId: countries[0].id,
          provinces,
          departments,
          externalRecords,
          datasetVersion,
        });
        const report = {
          mode: apply ? 'apply' : 'dry-run',
          provinceMatches: plan.provinces.length,
          provinces: plan.perProvince,
          departments: {
            total: plan.departments.length,
            insert: plan.departments.filter((x) => x.operation === 'insert')
              .length,
            update: plan.departments.filter((x) => x.operation === 'update')
              .length,
            skipped: plan.departments.filter((x) => x.operation === 'skip')
              .length,
          },
          provenance: {
            provinceRecordsToInsert: plan.provinces.filter(
              (x) => !x.externalExists,
            ).length,
            provinceLinksToInsert: plan.provinces.filter((x) => !x.linkExists)
              .length,
            departmentRecordsToInsert: plan.departments.filter(
              (x) => x.operation === 'insert',
            ).length,
            departmentLinksToInsert: plan.departments.filter(
              (x) => x.operation === 'insert',
            ).length,
          },
          conflicts: plan.conflicts,
          existingCatalog: {
            provinces: provinces.length,
            departments: departments.length,
          },
          secondRunWithSameSnapshot: {
            inserts: 0,
            updates: 0,
            uniqueKeys:
              'GEOREF/objectType/externalId/datasetVersion and provinceId/slug',
          },
        };
        console.log('report', JSON.stringify(report, null, 2));
        if (plan.conflicts.length)
          throw new Error(
            `${plan.conflicts.length} conflicts; nothing imported`,
          );
        if (!apply) return;

        for (const p of plan.provinces) {
          if (p.externalExists && p.linkExists) continue;
          const record = p.externalExists
            ? await tx.geoExternalRecord.findUniqueOrThrow({
                where: {
                  source_objectType_externalId_datasetVersion: {
                    source: 'GEOREF',
                    objectType: 'PROVINCE',
                    externalId: p.source.id,
                    datasetVersion,
                  },
                },
              })
            : await tx.geoExternalRecord.create({
                data: {
                  source: 'GEOREF',
                  objectType: 'PROVINCE',
                  externalId: p.source.id,
                  datasetVersion,
                  originalName: p.source.nombre,
                  originalClass: p.source.categoria,
                  sourceReference: `${SOURCE_URL}provincias.json`,
                  capturedAt: sourceProvinces.capturedAt,
                },
              });
          if (!p.linkExists)
            await tx.geoCorrespondence.create({
              data: {
                externalRecordId: record.id,
                provinceId: p.provinceId,
                relation: 'IDENTITY',
                status: 'PENDING',
                method: 'OFFICIAL_ISO_3166_2',
                evidence: {
                  georefProvinceId: p.source.id,
                  isoId: p.source.iso_id,
                  snapshot: datasetVersion,
                },
              },
            });
        }
        for (const d of plan.departments) {
          if (d.operation === 'skip') continue;
          if (d.operation === 'update') {
            await tx.department.update({
              where: { id: d.existingId! },
              data: { name: d.source.nombre, kind: d.kind, search: d.search },
            });
            continue;
          }
          const target = await tx.department.create({
            data: {
              provinceId: d.provinceId,
              kind: d.kind,
              name: d.source.nombre,
              slug: d.slug,
              search: d.search,
            },
          });
          await tx.geoExternalRecord.create({
            data: {
              source: 'GEOREF',
              objectType: 'DEPARTMENT',
              externalId: d.source.id,
              datasetVersion,
              originalName: d.source.nombre,
              originalClass: d.source.categoria,
              externalParentId: d.source.provincia.id,
              sourceReference: `${SOURCE_URL}departamentos.json`,
              capturedAt: sourceDepartments.capturedAt,
              correspondences: {
                create: {
                  departmentId: target.id,
                  relation: 'IDENTITY',
                  status: 'PENDING',
                  method: 'OFFICIAL_PARENT_ID',
                  evidence: {
                    georefDepartmentId: d.source.id,
                    georefProvinceId: d.source.provincia.id,
                    snapshot: datasetVersion,
                  },
                },
              },
            },
          });
        }
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10_000,
        timeout: 180_000,
      },
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

void main().catch((error) => {
  console.error(
    'Georef department import aborted:',
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
});
