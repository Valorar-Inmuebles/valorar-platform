import 'reflect-metadata';
import { Module, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import request from 'supertest';
import { GeoModule } from '../src/modules/geo/geo.module';
import { GeoController } from '../src/modules/geo/controllers/geo.controller';
import { GeoRepository } from '../src/modules/geo/repositories/geo.repository';
import { GeoService } from '../src/modules/geo/services/geo.service';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';

@Module({ imports: [PrismaModule, GeoModule] })
class GeoSmokeModule {}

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
    throw new Error('Development-only HTTP smoke guard failed');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    options: '-c default_transaction_read_only=on',
  });
  let verifiedIdentity: {
    project: string;
    branch: string;
    endpoint: string;
  } | null = null;
  try {
    const identity = (
      await pool.query<{ project: string; branch: string; endpoint: string }>(`
      SELECT current_setting('neon.project_id',true) project,
      current_setting('neon.branch_id',true) branch,
      current_setting('neon.endpoint_id',true) endpoint`)
    ).rows[0];
    if (
      identity.project !== 'square-lab-71259415' ||
      identity.branch !== 'br-hidden-mud-ach3itrr' ||
      identity.endpoint !== 'ep-super-glade-ac3ywgv7'
    )
      throw new Error('Unexpected Neon identity');
    verifiedIdentity = identity;
  } finally {
    await pool.end();
  }

  // tsx does not emit design:paramtypes; the production Nest build does.
  // Supply exactly the three constructor types in this source-level smoke.
  Reflect.defineMetadata('design:paramtypes', [PrismaService], GeoRepository);
  Reflect.defineMetadata('design:paramtypes', [GeoRepository], GeoService);
  Reflect.defineMetadata('design:paramtypes', [GeoService], GeoController);
  const app = await NestFactory.create(GeoSmokeModule, { logger: ['error'] });
  try {
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    const db = app.get(PrismaService);
    // Resolve the real province by verified ISO, not its market-facing label.
    const caba = await db.province.findFirst({
      where: { isoCode: 'AR-C', country: { iso2: 'AR' } },
    });
    if (!caba) throw new Error('Missing accredited CABA province');
    const department = await db.department.findFirst({
      where: { provinceId: caba.id, name: 'Comuna 14' },
    });
    if (!department) throw new Error('Missing accredited CABA/Comuna 14');
    const legacyId = 'cmuec7qhh0bfw5cusiys5lwbn';
    const utaCode = '020140001010001';
    const official = await db.geoExternalRecord.findFirst({
      where: { source: 'UTA', objectType: 'LOCALITY', externalId: utaCode },
      include: { correspondences: { select: { localityId: true } } },
    });
    const v2Id = official?.correspondences[0]?.localityId;
    if (!v2Id || v2Id === legacyId)
      throw new Error('UTA/V1 Palermo identities not separated');
    const http = request(app.getHttpServer() as Parameters<typeof request>[0]);
    const parsed = <T>(text: string): T => JSON.parse(text) as T;
    const provinces = parsed<Array<{ id: string }>>(
      (await http.get('/geo/provinces').expect(200)).text,
    );
    const departments = parsed<Array<{ id: string }>>(
      (await http.get(`/geo/v2/provinces/${caba.id}/departments`).expect(200))
        .text,
    );
    const oldList = parsed<Array<{ id: string }>>(
      (
        await http
          .get(`/geo/provinces/${caba.id}/localities`)
          .query({ q: 'Palermo' })
          .expect(200)
      ).text,
    );
    const oldSearch = parsed<Array<{ id: string }>>(
      (
        await http
          .get('/geo/localities/search')
          .query({ q: 'Palermo', provinceId: caba.id })
          .expect(200)
      ).text,
    );
    const newList = parsed<Array<{ id: string; slug: string }>>(
      (
        await http
          .get(`/geo/v2/departments/${department.id}/localities`)
          .query({ q: 'Palermo' })
          .expect(200)
      ).text,
    );
    await http
      .get('/geo/v2/departments/not-a-department/localities')
      .expect(404);
    if (
      provinces.length !== 24 ||
      departments.length !== 15 ||
      !departments.some((x) => x.id === department.id) ||
      !oldList.some((x) => x.id === legacyId) ||
      oldList.some((x) => x.id === v2Id) ||
      !oldSearch.some((x) => x.id === legacyId) ||
      oldSearch.some((x) => x.id === v2Id) ||
      !newList.some(
        (x) => x.id === v2Id && x.slug.endsWith(`-uta-${utaCode}`),
      ) ||
      newList.some((x) => x.id === legacyId)
    )
      throw new Error('V1/V2 HTTP catalog isolation failed');
    console.log(
      JSON.stringify(
        {
          identity: verifiedIdentity,
          provinces: provinces.length,
          cabaDepartments: departments.length,
          legacyPalermoId: legacyId,
          officialUtaPalermoId: v2Id,
          v1List: oldList.length,
          v1Search: oldSearch.length,
          v2Search: newList.length,
          missingDepartment: 404,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
}
void main().catch((e) => {
  console.error(
    'UTA Geo HTTP smoke failed:',
    e instanceof Error ? e.message : String(e),
  );
  process.exitCode = 1;
});
