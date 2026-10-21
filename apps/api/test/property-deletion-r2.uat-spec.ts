/** Explicit opt-in Jest file, excluded from builds and from normal testMatch.
 * Uses the E4 local API/Admin method and E3B.5 fixture-scoped ALS gate. */
jest.mock(
  '../src/modules/property-permanent-deletion/engine/property-deletion-execution-gate',
  () => ({ assertPropertyDeletionExecutionReleased: jest.fn() }),
);
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import type { ChildProcess } from 'node:child_process';
import { parse } from 'dotenv';
import { Pool } from 'pg';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { Request, Response, NextFunction } from 'express';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { PropertyPermanentDeletionModule } from '../src/modules/property-permanent-deletion/property-permanent-deletion.module';
import { PropertyPermanentDeletionService } from '../src/modules/property-permanent-deletion/property-permanent-deletion.service';
import { PropertyDeletionEngineService } from '../src/modules/property-permanent-deletion/engine/property-deletion-engine.service';
import { PropertyDeletionEngineRepository } from '../src/modules/property-permanent-deletion/engine/property-deletion-engine.repository';
import { assertPropertyDeletionExecutionReleased } from '../src/modules/property-permanent-deletion/engine/property-deletion-execution-gate';
import { PropertyRecoveryRepository } from '../src/modules/property-permanent-deletion/recovery/property-recovery.repository';
import { PropertyRecoveryService } from '../src/modules/property-permanent-deletion/recovery/property-recovery.service';
import {
  manifestV2,
  objectIdentity,
} from '../src/modules/property-permanent-deletion/recovery/property-recovery.protocol';
import { PropertyWebRepository } from '../src/modules/property-permanent-deletion/web/property-web.repository';
import { PropertyWebWorker } from '../src/modules/property-permanent-deletion/web/property-web.worker';
import { PropertyWebTransport } from '../src/modules/property-permanent-deletion/web/property-web.transport';
import {
  webDigest,
  publicProbePaths,
} from '../src/modules/property-permanent-deletion/web/property-web.protocol';
import { PropertyStorageRepository } from '../src/modules/storage/property-storage.repository';
import { storageDigest } from '../src/modules/storage/property-storage.types';
import { PropertyModule } from '../src/modules/property/property.module';
import { PropertyFeatureModule } from '../src/modules/property-feature/property-feature.module';
import { PropertyFeatureAssignmentModule } from '../src/modules/property-feature-assignment/property-feature-assignment.module';
import { PublicPropertyModule } from '../src/modules/public-property/public-property.module';
import { UserModule } from '../src/modules/user/user.module';
import { OrganizationModule } from '../src/modules/organization/organization.module';
import { GeoModule } from '../src/modules/geo/geo.module';
import { RunOwnedR2Fixture } from './property-deletion-r2.fixture';
import {
  LocalBrowser,
  localNext,
  until,
  delay,
} from './property-deletion-local-browser';

async function availablePort() {
  const server = createServer();
  await new Promise<void>((done, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', done);
  });
  const port = (server.address() as { port: number }).port;
  await new Promise<void>((done) => server.close(() => done()));
  return port;
}
async function baseline(pool: Pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const tables = (
      await client.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
      )
    ).rows;
    const result = new Map<string, Map<string, number>>();
    for (const { tablename } of tables) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(tablename))
        throw new Error('TABLE_GUARD');
      const rows = (
        await client.query<{ digest: string; count: number }>(
          `SELECT md5(row_to_json(t)::text) digest,count(*)::int count FROM "${tablename}" t GROUP BY 1`,
        )
      ).rows;
      result.set(tablename, new Map(rows.map((r) => [r.digest, r.count])));
    }
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

it('R2 real single-run fixture: Admin to PostgreSQL/R2/local Web COMPLETED', async () => {
  const prefix = `r2-uat-${randomUUID()}`,
    tenantId = `${prefix}-tenant`,
    propertyId = `${prefix}-property`;
  const alias = `${prefix}-alias`,
    siteId = `${prefix}-site`,
    deploymentId = prefix;
  const env = parse(
    readFileSync(resolve(__dirname, '../.env.development.local')),
  );
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
  });
  const context = new AsyncLocalStorage<string>();
  const actualGate = jest.requireActual<{
    assertPropertyDeletionExecutionReleased: () => never;
  }>(
    '../src/modules/property-permanent-deletion/engine/property-deletion-execution-gate',
  );
  let app: INestApplication | undefined, prisma: PrismaService | undefined;
  let webProcess: ChildProcess | undefined,
    adminProcess: ChildProcess | undefined,
    browser: LocalBrowser | undefined;
  let r2: RunOwnedR2Fixture | undefined,
    before: Awaited<ReturnType<typeof baseline>> | undefined;
  let operationId: string | undefined,
    actor: ReturnType<AuthService['toAuthenticatedUser']> | undefined,
    su: typeof actor;
  let completed = false,
    tenantCreated = false,
    acquired = false;
  const gatePath = resolve(
    __dirname,
    '../src/modules/property-permanent-deletion/engine/property-deletion-execution-gate.ts',
  );
  expect(storageDigest(readFileSync(gatePath))).toBe(
    'b987c94f0605fb56e0e02bc0f0377d6bc9c013fe90e31ea89a7f0884f3abcbd3',
  );
  try {
    expect(
      (
        await pool.query(
          "SELECT current_setting('neon.project_id') project,current_setting('neon.branch_id') branch,current_setting('neon.endpoint_id') endpoint,current_database() database",
        )
      ).rows,
    ).toEqual([
      {
        project: 'square-lab-71259415',
        branch: 'br-hidden-mud-ach3itrr',
        endpoint: 'ep-super-glade-ac3ywgv7',
        database: 'neondb',
      },
    ]);
    expect(() =>
      actualGate.assertPropertyDeletionExecutionReleased(),
    ).toThrow();
    r2 = new RunOwnedR2Fixture(env, tenantId, propertyId);
    await r2.preflight();
    browser = await LocalBrowser.open();
    before = await baseline(pool);
    const storage = r2;
    for (const key of Object.keys(env).filter((k) => k.startsWith('STORAGE_')))
      process.env[key] = env[key];
    const secret = randomUUID() + randomUUID();
    process.env.PROPERTY_WEB_LOCAL_R2_SECRET = secret;
    process.env.PROPERTY_WEB_WORKER_ENABLED = 'false';
    const module = await Test.createTestingModule({
      imports: [
        PrismaModule,
        PropertyPermanentDeletionModule,
        PropertyModule,
        PropertyFeatureModule,
        PropertyFeatureAssignmentModule,
        PublicPropertyModule,
        UserModule,
        OrganizationModule,
        GeoModule,
      ],
    }).compile();
    module.useLogger(false);
    app = module.createNestApplication({ logger: false });
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    const db = module.get<PrismaService>(PrismaService);
    prisma = db;
    await db.$connect();
    await db.tenant.create({
      data: {
        id: tenantId,
        name: 'R2 single-run synthetic UAT',
        slug: tenantId,
      },
    });
    tenantCreated = true;
    const auth = module.get(AuthService);
    for (const role of ['TENANT_ADMIN', 'SUPER_ADMIN'] as const) {
      const user = await db.user.create({
        data: {
          id: `${prefix}-${role}`,
          tenantId: role === 'SUPER_ADMIN' ? null : tenantId,
          role,
          email: `${prefix}-${role}@example.invalid`,
          firstName: 'Synthetic',
          lastName: 'R2',
          name: 'Synthetic R2',
          passwordHash: 'not-a-login-credential',
        },
      });
      if (role === 'TENANT_ADMIN') actor = auth.toAuthenticatedUser(user);
      else su = auth.toAuthenticatedUser(user);
    }
    const admin = actor!;
    const authorization = module.get(PropertyPermanentDeletionService);
    await authorization.configure(tenantId, su!, {
      enabled: true,
      expectedVersion: 0,
    });
    const root = await db.property.create({
      data: {
        id: propertyId,
        tenantId,
        createdById: admin.id,
        title: 'Casa sintética eliminación R2',
        internalCode: 'UAT-R2',
        slug: alias,
        propertyType: 'HOUSE',
        city: 'Synthetic',
        isActive: true,
      },
    });
    await db.propertyContractHistoryEvidence.create({
      data: {
        tenantId,
        propertyId,
        origin: 'VERIFIED_NEW_IDENTITY',
        coverageFrom: root.contractHistoryTrackedSince,
        evidenceRef: `authorized-new-fixture:${propertyId}`,
        evidenceDigest: storageDigest(propertyId),
      },
    });
    const intentId = randomUUID(),
      key = `owned-v1/${intentId}.png`;
    const bytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aT1sAAAAASUVORK5CYII=',
      'base64',
    );
    const uploads = new PropertyStorageRepository(db);
    await uploads.issue({
      id: intentId,
      tenantId,
      propertyId,
      backendId: storage.backendId,
      namespace: storage.bucket,
      storageKey: key,
      publicUrl: `${storage.publicBase}/${key}`,
      origin: 'CONTROLLED_UPLOAD',
      exclusive: true,
      mimeType: 'image/png',
      fileSize: bytes.length,
      contentDigest: storageDigest(bytes),
      requestKeyHash: storageDigest(intentId),
      requestHash: storageDigest(propertyId + intentId),
    });
    await uploads.claim(tenantId, propertyId, intentId);
    const receipt = await storage.acquire(intentId, bytes);
    acquired = true;
    await uploads.settle(tenantId, propertyId, intentId, {
      receiptDigest: receipt.receiptDigest,
      generation: receipt.generation,
    });
    await storage.publicProbe(200);
    const listing = await db.propertyListing.create({
      data: {
        tenantId,
        propertyId,
        listingType: 'SALE',
        status: 'ACTIVE',
        isFeatured: true,
        publishedAt: new Date(),
      },
    });
    await db.propertyPrice.create({
      data: {
        tenantId,
        listingId: listing.id,
        amount: 1,
        currency: 'USD',
        isPrimary: true,
      },
    });
    await db.property.update({
      where: { id: propertyId },
      data: { slug: propertyId },
    });
    const webPort = await availablePort(),
      adminPort = await availablePort();
    const webOrigin = `http://127.0.0.1:${webPort}`,
      adminOrigin = `http://127.0.0.1:${adminPort}`;
    await db.propertyWebSite.create({
      data: {
        id: siteId,
        tenantId,
        origins: [webOrigin],
        deploymentId,
        credentialRef: 'PROPERTY_WEB_LOCAL_R2_SECRET',
      },
    });
    const engine = module.get<PropertyDeletionEngineService>(
        PropertyDeletionEngineService,
      ),
      engineRepo = module.get<PropertyDeletionEngineRepository>(
        PropertyDeletionEngineRepository,
      );
    const commit = engineRepo.commitDeletion.bind(
      engineRepo,
    ) as PropertyDeletionEngineRepository['commitDeletion'];
    jest
      .mocked(assertPropertyDeletionExecutionReleased)
      .mockImplementation((() => {
        if (context.getStore() !== propertyId || !acquired)
          actualGate.assertPropertyDeletionExecutionReleased();
      }) as () => never);
    jest
      .spyOn(engineRepo, 'commitDeletion')
      .mockImplementation((tx, tenant, op, prop, user, now) => {
        if (
          tenant !== tenantId ||
          prop !== propertyId ||
          user !== admin.id ||
          op !== operationId ||
          context.getStore() !== propertyId
        )
          actualGate.assertPropertyDeletionExecutionReleased();
        return commit(tx, tenant, op, prop, user, now);
      });
    const recovery = new PropertyRecoveryService(
      new PropertyRecoveryRepository(db),
      storage,
      {
        withdraw: async (identity, destinations) => {
          expect(destinations).toEqual([
            { siteId, deploymentId, origins: [webOrigin] },
          ]);
          expect((await storage.inspect(identity)).state).toBe('ABSENT');
          return {
            identityDigest: webDigest(identity),
            destinationsDigest: webDigest(destinations),
            receiptDigest: await storage.publicProbe(404),
            scope: 'PROVIDER_VERIFIED',
            outcome: 'VERIFIED',
          };
        },
      },
      new PropertyWebWorker(
        new PropertyWebRepository(db),
        new PropertyWebTransport(),
      ),
    );
    const execute = engine.execute.bind(
      engine,
    ) as PropertyDeletionEngineService['execute'];
    jest
      .spyOn(engine, 'execute')
      .mockImplementation(async (tenant, op, user) => {
        if (tenant !== tenantId || user.id !== admin.id)
          return execute(tenant, op, user);
        const stored = await db.propertyDeletionOperation.findFirstOrThrow({
          where: { id: op, tenantId, propertyId },
        });
        if (operationId && operationId !== op)
          throw new Error('FIXTURE_OPERATION_CONFLICT');
        operationId = op;
        const m = manifestV2(stored.manifest, stored.manifestHash);
        expect(m.resources).toHaveLength(1);
        storage.bind(objectIdentity(m, op, m.resources[0]));
        await expect(
          storage.deleteExact(
            { ...objectIdentity(m, op, m.resources[0]), storageKey: 'unknown' },
            `${op}:${m.resources[0].resourceKey}`,
          ),
        ).rejects.toThrow('OWNERSHIP_UNVERIFIED');
        await expect(
          storage.deleteExact(
            { ...objectIdentity(m, op, m.resources[0]), tenantId: 'other' },
            `${op}:${m.resources[0].resourceKey}`,
          ),
        ).rejects.toThrow('OWNERSHIP_UNVERIFIED');
        expect(storage.deleteAttempts).toBe(0);
        await context.run(propertyId, () => execute(tenant, op, user));
        // Exercise durable recovery after losing the first real DELETE reply.
        for (let attempt = 0; attempt < 4; attempt++) {
          await recovery.recover(tenantId, op);
          const current = await db.propertyDeletionOperation.findUniqueOrThrow({
            where: { id: op },
          });
          if (current.state === 'COMPLETED') break;
          const task = await db.propertyDeletionWebTask.findFirst({
            where: { operationId: op, tenantId },
          });
          const due = Math.max(
            current.nextAttemptAt?.getTime() ?? 0,
            task?.nextAttemptAt?.getTime() ?? 0,
          );
          console.info(
            JSON.stringify({
              fixtureRecovery: current.state,
              storage: current.storageState,
              web: current.webState,
              error: current.recoveryError,
              webError: task?.errorCode,
            }),
          );
          await delay(Math.max(0, due - Date.now()) + 100);
        }
        return engine.get(tenantId, op, user);
      });
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/public/') && req.query.tenantId !== tenantId) {
        res.status(404).end();
        return;
      }
      if (
        req.method !== 'GET' &&
        !(
          req.method === 'POST' &&
          (req.path ===
            `/properties/${propertyId}/permanent-deletion-request` ||
            /^\/properties\/permanent-deletion-operations\/[^/]+\/execute$/.test(
              req.path,
            ))
        )
      ) {
        res.status(403).end();
        return;
      }
      next();
    });
    await app.listen(0, '127.0.0.1');
    const apiOrigin = await app.getUrl();
    webProcess = await localNext(
      'web',
      webPort,
      {
        API_URL: apiOrigin,
        NEXT_PUBLIC_API_URL: apiOrigin,
        TENANT_ID: tenantId,
        PROPERTY_WEB_SITE_ID: siteId,
        PROPERTY_WEB_DEPLOYMENT_ID: deploymentId,
        PROPERTY_RETIREMENT_SECRET: secret,
        NEXT_PUBLIC_SITE_URL: webOrigin,
      },
      true,
    );
    adminProcess = await localNext(
      'admin',
      adminPort,
      { API_URL: apiOrigin },
      true,
    );
    for (const path of [
      '/',
      '/propiedades',
      `/propiedades/${propertyId}`,
      '/sitemap.xml',
    ]) {
      const response = await fetch(webOrigin + path);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain(propertyId);
    }
    await db.property.update({
      where: { id: propertyId },
      data: { isActive: false },
    });
    // No bypass to prepare eligibility or to the actual Admin Server Action.
    await browser.call('Network.enable');
    await browser.call('Network.setCookie', {
      name: 'access_token',
      value: auth.signToken(admin),
      url: adminOrigin,
      httpOnly: true,
      sameSite: 'Lax',
    });
    await browser.call('Page.navigate', {
      url: `${adminOrigin}/propiedades/${propertyId}`,
    });
    await until(
      async () =>
        (await browser!.evaluate(
          `!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Eliminar definitivamente'&&!b.disabled)`,
        )) === true,
    );
    await browser.evaluate(
      `Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Eliminar definitivamente').click()`,
    );
    await until(
      async () =>
        (await browser!.evaluate(
          `!!document.querySelector('#deletion-confirmation') && !!Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Solicitar eliminación')`,
        )) === true,
    );
    await browser.evaluate(
      `(()=>{const i=document.querySelector('#deletion-confirmation'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'ELIMINAR');i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));})()`,
    );
    await until(
      async () =>
        (await browser!.evaluate(
          `!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Solicitar eliminación'&&!b.disabled)`,
        )) === true,
    );
    await browser.evaluate(
      `Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Solicitar eliminación'&&!b.disabled).click()`,
    );
    await until(
      async () =>
        (await browser!.evaluate(
          `location.pathname.includes('/propiedades/eliminacion/') && document.body.innerText.includes('Completada')`,
        )) === true,
      240000,
    );
    expect(operationId).toBeTruthy();
    const op = await db.propertyDeletionOperation.findUniqueOrThrow({
      where: { id: operationId! },
    });
    expect(op).toMatchObject({
      state: 'COMPLETED',
      storageState: 'SUCCEEDED',
      webState: 'SUCCEEDED',
    });
    expect(await db.property.count({ where: { id: propertyId } })).toBe(0);
    expect(
      await db.propertyImage.count({ where: { tenantId, propertyId } }),
    ).toBe(0);
    expect(
      await db.propertyListing.count({ where: { tenantId, propertyId } }),
    ).toBe(0);
    expect(
      await db.propertyPrice.count({
        where: { tenantId, listingId: listing.id },
      }),
    ).toBe(0);
    expect(
      await db.propertyIdentityReservation.count({
        where: { tenantId, logicalPropertyId: propertyId, state: 'RETIRED' },
      }),
    ).toBe(3);
    expect(
      await db.propertyDeletionEvent.count({
        where: { tenantId, operationId: op.id, type: 'COMPLETED' },
      }),
    ).toBe(1);
    expect(storage.deleteAttempts).toBe(1);
    const m = manifestV2(op.manifest, op.manifestHash);
    expect(
      (await storage.inspect(objectIdentity(m, op.id, m.resources[0]))).state,
    ).toBe('ABSENT');
    for (const path of [...publicProbePaths, '/propiedades?search=synthetic']) {
      const response = await fetch(webOrigin + path);
      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).not.toContain(propertyId);
      expect(body).not.toContain(alias);
    }
    const variants: Record<string, string>[] = [
      {},
      { rsc: '1' },
      { 'next-router-prefetch': '1' },
    ];
    for (const slug of [propertyId, alias])
      for (const headers of variants) {
        const response = await fetch(`${webOrigin}/propiedades/${slug}`, {
          headers,
        });
        expect(response.status).toBe(410);
        expect(response.headers.get('cache-control')).toContain('no-store');
        expect(await response.text()).toContain('Propiedad retirada');
      }
    completed = true;
    console.info(
      JSON.stringify({
        integral: 'PASS',
        postgres: 'PASS',
        r2: 'PASS',
        web: 'PASS',
        operationId,
        state: op.state,
        deleteAttempts: storage.deleteAttempts,
      }),
    );
  } finally {
    browser?.close();
    webProcess?.kill();
    adminProcess?.kill();
    if (prisma && tenantCreated) {
      if (operationId && actor && app) {
        const op = await prisma.propertyDeletionOperation.findUnique({
          where: { id: operationId },
        });
        if (op && !op.dbDeletedAt)
          await app
            .get(PropertyDeletionEngineService)
            .abort(tenantId, operationId, actor);
      }
      if (su && app) {
        const service = app.get(PropertyPermanentDeletionService);
        const config = await service.getConfiguration(tenantId, su);
        if (config.enabled)
          await service.configure(tenantId, su, {
            enabled: false,
            expectedVersion: config.version,
          });
      }
      await prisma.user.updateMany({
        where: { id: { startsWith: prefix } },
        data: { isActive: false },
      });
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { status: 'SUSPENDED' },
      });
    }
    try {
      if (before) {
        const after = await baseline(pool);
        for (const [table, hashes] of before)
          for (const [hash, count] of hashes)
            expect({ table, count: after.get(table)?.get(hash) ?? 0 }).toEqual({
              table,
              count,
            });
        console.info(
          JSON.stringify({
            preexistingTablesPreserved: before.size,
            completed,
            fixture: prefix,
          }),
        );
      }
      expect(storageDigest(readFileSync(gatePath))).toBe(
        'b987c94f0605fb56e0e02bc0f0377d6bc9c013fe90e31ea89a7f0884f3abcbd3',
      );
    } finally {
      r2?.close();
      context.disable();
      jest.restoreAllMocks();
      if (app) await app.close();
      await pool.end();
      delete process.env.PROPERTY_WEB_LOCAL_R2_SECRET;
    }
  }
}, 1200000);
