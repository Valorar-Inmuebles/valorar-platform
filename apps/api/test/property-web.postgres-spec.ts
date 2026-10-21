import 'reflect-metadata';
import { randomUUID, createHash } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { Server } from 'node:http';
import { Pool } from 'pg';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { PublicPropertyModule } from '../src/modules/public-property/public-property.module';
import { PropertyWebRepository } from '../src/modules/property-permanent-deletion/web/property-web.repository';
import { PropertyWebWorker } from '../src/modules/property-permanent-deletion/web/property-web.worker';
import { enqueuePropertyWebTasks } from '../src/modules/property-permanent-deletion/web/property-web.enqueue';
import {
  RetirementPayload,
  webDigest,
} from '../src/modules/property-permanent-deletion/web/property-web.protocol';
import type { PropertyWebTransport } from '../src/modules/property-permanent-deletion/web/property-web.transport';
import { PropertyDeletionEngineRepository } from '../src/modules/property-permanent-deletion/engine/property-deletion-engine.repository';

describe('E3B.4 durable Web — synthetic missing roots and simulated HTTP only', () => {
  const prefix = `e3b4-${randomUUID()}`;
  const tenantId = `${prefix}-tenant`,
    other = `${prefix}-other`,
    multi = `${prefix}-multi`;
  const siteId = `${prefix}-site`;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let prisma: PrismaService,
    repository: PropertyWebRepository,
    app: INestApplication;
  let baseline: string[] = [];
  let failure = false;
  let current: RetirementPayload;
  const network = jest.fn(
    async (
      _origin: string,
      path: string,
      body?: { payload: RetirementPayload; payloadDigest: string },
    ) => {
      await Promise.resolve();
      if (failure) throw new Error('synthetic Web unavailable; no real HTTP');
      if (body) {
        current = body.payload;
        return {
          status: 200,
          headers: {},
          body: JSON.stringify({
            ...current,
            payloadDigest: body.payloadDigest,
            outcome: 'INVALIDATED',
          }),
        };
      }
      return {
        status: path.startsWith('/propiedades/') ? 410 : 200,
        headers: {
          'x-property-protocol': '1',
          'x-property-site': current.siteId,
          'x-property-deployment': 'synthetic-e3b4',
          'x-property-revision': String(current.revision),
          'cache-control': 'private, no-store',
          'x-property-state': 'GONE',
        },
        body: path.startsWith('/propiedades/')
          ? 'Propiedad retirada'
          : path === '/sitemap.xml'
            ? '<urlset/>'
            : '<span data-property-publication="featured"></span><span data-property-publication="recent"></span><span data-property-publication="list"></span>',
      };
    },
  );
  const transport = { request: network } as unknown as PropertyWebTransport;
  const worker = () => new PropertyWebWorker(repository, transport);
  beforeAll(async () => {
    expect(
      (
        await pool.query(
          `SELECT current_setting('neon.project_id') project,current_setting('neon.branch_id') branch,current_setting('neon.endpoint_id') endpoint,current_database() database`,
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
    baseline = (
      await pool.query<{ id: string }>('SELECT id FROM "Property"')
    ).rows.map((r) => r.id);
    const module = await Test.createTestingModule({
      imports: [PrismaModule, PublicPropertyModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = module.get(PrismaService);
    repository = new PropertyWebRepository(prisma);
    await prisma.tenant.createMany({
      data: [tenantId, other, multi].map((id) => ({
        id,
        name: 'Synthetic E3B.4',
        slug: id,
      })),
    });
    await prisma.propertyWebSite.create({
      data: {
        id: siteId,
        tenantId,
        origins: [
          'https://synthetic.invalid',
          'https://alias.synthetic.invalid',
        ],
        deploymentId: 'synthetic-e3b4',
        credentialRef: 'PROPERTY_WEB_POSTGRES_TEST_SECRET',
      },
    });
    for (const suffix of ['a', 'b'])
      await prisma.propertyWebSite.create({
        data: {
          id: `${prefix}-${suffix}`,
          tenantId: multi,
          origins: [`https://${suffix}.synthetic.invalid`],
          deploymentId: 'synthetic-e3b4',
          credentialRef: 'PROPERTY_WEB_POSTGRES_TEST_SECRET',
        },
      });
    process.env.PROPERTY_WEB_POSTGRES_TEST_SECRET =
      'synthetic-e3b4-credential-not-for-real-endpoints';
  });
  afterAll(async () => {
    try {
      failure = false;
      await prisma.propertyDeletionWebTask.updateMany({
        where: {
          tenantId: { in: [tenantId, multi] },
          state: { in: ['RETRY', 'PENDING'] },
        },
        data: { nextAttemptAt: new Date(0) },
      });
      await worker().tick(tenantId);
      await worker().tick(multi);
      await prisma.tenant.updateMany({
        where: { id: { in: [tenantId, other, multi] } },
        data: { status: 'SUSPENDED' },
      });
      expect(
        await prisma.propertyDeletionWebTask.count({
          where: {
            tenantId: { in: [tenantId, multi] },
            state: { not: 'VERIFIED' },
          },
        }),
      ).toBe(0);
      await prisma.tenant.updateMany({
        where: { id: { in: [tenantId, other, multi] } },
        data: { status: 'SUSPENDED' },
      });
      const ids = new Set(
        (
          await pool.query<{ id: string }>('SELECT id FROM "Property"')
        ).rows.map((r) => r.id),
      );
      expect(baseline.every((id) => ids.has(id))).toBe(true);
      expect(await prisma.property.count({ where: { tenantId } })).toBe(0);
      console.info(
        `E3B.4 synthetic post-commit fixtures retained; no Property ever created/deleted: ${prefix}`,
      );
    } finally {
      delete process.env.PROPERTY_WEB_POSTGRES_TEST_SECRET;
      if (app) await app.close();
      await pool.end();
    }
  });
  async function fixture(targetTenant = tenantId) {
    const propertyId = randomUUID(),
      operationId = randomUUID();
    const slugs = [`old-${propertyId}`, `retired-${propertyId}`].sort();
    await prisma.$transaction(async (tx) => {
      await tx.propertyDeletionOperation.create({
        data: {
          id: operationId,
          tenantId: targetTenant,
          propertyId,
          actorUserId: 'synthetic:e3b4-no-real-property',
          idempotencyKeyHash: operationId,
          requestHash: operationId,
          manifest: { synthetic: true, neverHadRoot: true },
          manifestHash: operationId,
          expiresAt: new Date(),
          state: 'DB_DELETED',
          dbDeletedAt: new Date(),
          webState: 'PENDING',
        },
      });
      for (const [kind, value] of [
        ['PROPERTY_ID', propertyId],
        ...slugs.map((slug) => ['SLUG', slug]),
      ])
        await tx.propertyIdentityReservation.create({
          data: {
            id: randomUUID(),
            tenantId: targetTenant,
            kind,
            namespace: '',
            identityValue: value,
            identityDigest: createHash('sha256')
              .update(`property-identity-v1:${kind}::${value}`)
              .digest('hex'),
            logicalPropertyId: propertyId,
            state: 'RETIRED',
            operationId,
            retiredAt: new Date(),
          },
        });
      await enqueuePropertyWebTasks(tx, targetTenant, operationId, propertyId);
      await enqueuePropertyWebTasks(tx, targetTenant, operationId, propertyId);
    });
    return { propertyId, operationId, slugs };
  }
  it('enqueues idempotently and serves tenant-scoped 410 for all aliases, 404 otherwise', async () => {
    const f = await fixture();
    const tasks = await prisma.propertyDeletionWebTask.findMany({
      where: { operationId: f.operationId },
    });
    expect(tasks).toHaveLength(1);
    expect(tasks[0].retiredSlugs).toEqual(f.slugs);
    for (const slug of f.slugs) {
      await request(app.getHttpServer() as Server)
        .get(`/public/properties/${slug}`)
        .query({ tenantId })
        .expect(410);
      await request(app.getHttpServer() as Server)
        .get(`/public/properties/${slug}`)
        .query({ tenantId: other })
        .expect(404);
    }
    await request(app.getHttpServer() as Server)
      .get('/public/properties/never-existed')
      .query({ tenantId })
      .expect(404);
    await request(app.getHttpServer() as Server)
      .get('/public/properties')
      .query({ tenantId })
      .expect(200)
      .expect(({ body }: { body: { data: unknown[] } }) =>
        expect(body.data).toEqual([]),
      );
    const revision = await request(app.getHttpServer() as Server)
      .get('/public/property-publication')
      .query({ tenantId })
      .expect(200);
    expect((revision.body as { revision: number }).revision).toBe(
      tasks[0].revision,
    );
    await worker().tick(tenantId, f.operationId);
  });
  it('persists retry/backoff on Web outage; new worker instance recovers without another operation', async () => {
    const f = await fixture();
    failure = true;
    await worker().tick(tenantId, f.operationId);
    let task = await prisma.propertyDeletionWebTask.findFirstOrThrow({
      where: { operationId: f.operationId },
    });
    expect(task.state).toBe('RETRY');
    expect(task.errorCode).toBe('DESTINATION');
    expect(task.attempts).toBe(1);
    expect(task.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    await expect(
      prisma.propertyDeletionOperation.update({
        where: { id: f.operationId },
        data: { webState: 'SUCCEEDED' },
      }),
    ).rejects.toThrow('PROPERTY_WEB_VERIFICATION_REQUIRED');
    failure = false;
    await prisma.propertyDeletionWebTask.update({
      where: { id: task.id },
      data: { nextAttemptAt: new Date(0) },
    });
    repository = new PropertyWebRepository(prisma);
    await worker().tick(tenantId, f.operationId);
    task = await prisma.propertyDeletionWebTask.findUniqueOrThrow({
      where: { id: task.id },
    });
    expect(task.state).toBe('VERIFIED');
    expect(task.attempts).toBe(2);
    const op = await prisma.propertyDeletionOperation.findUniqueOrThrow({
      where: { id: f.operationId },
    });
    expect(op.webState).toBe('SUCCEEDED');
    expect(op.state).toBe('DB_DELETED');
    expect(op.storageState).toBe('NOT_STARTED');
  });
  it('SKIP LOCKED gives one winner and expired leases fence the previous worker', async () => {
    const f = await fixture();
    const claims = await Promise.all([
      repository.claim(tenantId, f.operationId),
      new PropertyWebRepository(prisma).claim(tenantId, f.operationId),
    ]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    const old = claims.find(Boolean)!;
    await prisma.propertyDeletionWebTask.update({
      where: { id: old.id },
      data: { leaseUntil: new Date(Date.now() - 1000) },
    });
    const recovered = (await new PropertyWebRepository(prisma).claim(
      tenantId,
      f.operationId,
    ))!;
    expect(recovered.id).toBe(old.id);
    expect(recovered.leaseToken).not.toBe(old.leaseToken);
    expect(await repository.heartbeat(old)).toBe(false);
    expect(
      await repository.finish(old, { synthetic: true }, { synthetic: true }),
    ).toBe(false);
    await worker().process(recovered);
    expect((await repository.find(recovered.id))?.state).toBe('VERIFIED');
  });
  it('freezes payload, destinations and verified evidence; detects a changed manifest before HTTP', async () => {
    const f = await fixture();
    const task = (await repository.claim(tenantId, f.operationId))!;
    await expect(
      prisma.propertyDeletionWebTask.update({
        where: { id: task.id },
        data: { retiredSlugs: ['forged'] },
      }),
    ).rejects.toThrow('PROPERTY_WEB_TASK_IMMUTABLE');
    await expect(
      prisma.propertyWebSite.create({
        data: {
          id: randomUUID(),
          tenantId,
          origins: ['https://other.invalid'],
          credentialRef: 'SYNTHETIC_SECRET',
          deploymentId: 'synthetic',
        },
      }),
    ).rejects.toThrow('PROPERTY_WEB_SITE_RECONCILIATION_REQUIRED');
    const calls = network.mock.calls.length;
    await worker().process({ ...task, payloadDigest: webDigest('changed') });
    expect(network.mock.calls).toHaveLength(calls);
    await prisma.propertyDeletionWebTask.update({
      where: { id: task.id },
      data: { nextAttemptAt: new Date(0) },
    });
    await worker().tick(tenantId, f.operationId);
    await expect(
      prisma.propertyDeletionWebTask.update({
        where: { id: task.id },
        data: { evidence: { synthetic: 'altered' } },
      }),
    ).rejects.toThrow('PROPERTY_WEB_TASK_IMMUTABLE');
    expect(
      (
        await prisma.propertyDeletionOperation.findUniqueOrThrow({
          where: { id: f.operationId },
        })
      ).webState,
    ).toBe('SUCCEEDED');
  });
  it('requires storage and durable Web evidence before COMPLETED; exercise is rolled back', async () => {
    const f = await fixture();
    await expect(
      prisma.propertyDeletionOperation.update({
        where: { id: f.operationId },
        data: {
          state: 'COMPLETED',
          completedAt: new Date(),
          storageState: 'SUCCEEDED',
          webState: 'SUCCEEDED',
        },
      }),
    ).rejects.toThrow('PROPERTY_WEB_VERIFICATION_REQUIRED');
    await worker().tick(tenantId, f.operationId);
    const rollback = new Error('synthetic-completion-rollback');
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.propertyDeletionOperation.update({
          where: { id: f.operationId },
          data: {
            state: 'COMPLETED',
            completedAt: new Date(),
            storageState: 'SUCCEEDED',
          },
        });
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    expect(
      (
        await prisma.propertyDeletionOperation.findUniqueOrThrow({
          where: { id: f.operationId },
        })
      ).completedAt,
    ).toBeNull();
  });
  it('gate rejects real execution before retirement, revision or outbox changes', async () => {
    const before = await prisma.propertyDeletionWebTask.count();
    const engine = new PropertyDeletionEngineRepository(prisma);
    await expect(
      prisma.$transaction((tx) =>
        engine.commitDeletion(
          tx,
          tenantId,
          randomUUID(),
          randomUUID(),
          'synthetic',
          new Date(),
        ),
      ),
    ).rejects.toMatchObject({ code: 'E3_NOT_READY' });
    expect(await prisma.propertyDeletionWebTask.count()).toBe(before);
  });
  it('zero destinations cannot silently succeed and registration rolls back atomically', async () => {
    const rollback = new Error('expected-no-sites');
    await expect(
      prisma.$transaction(async (tx) => {
        const id = randomUUID();
        await tx.propertyDeletionOperation.create({
          data: {
            id,
            tenantId: other,
            propertyId: id,
            actorUserId: 'synthetic',
            idempotencyKeyHash: id,
            requestHash: id,
            manifest: { synthetic: true },
            manifestHash: id,
            expiresAt: new Date(),
            state: 'DB_DELETED',
            dbDeletedAt: new Date(),
          },
        });
        try {
          await enqueuePropertyWebTasks(tx, other, id, id);
        } catch {
          throw rollback;
        }
      }),
    ).rejects.toBe(rollback);
    expect(
      await prisma.propertyDeletionOperation.count({
        where: { tenantId: other },
      }),
    ).toBe(0);
  });
  it('one verified site cannot complete Web while another destination remains pending', async () => {
    const f = await fixture(multi);
    expect(
      await prisma.propertyDeletionWebTask.count({
        where: { operationId: f.operationId },
      }),
    ).toBe(2);
    await worker().process((await repository.claim(multi, f.operationId))!);
    expect(
      (
        await prisma.propertyDeletionOperation.findUniqueOrThrow({
          where: { id: f.operationId },
        })
      ).webState,
    ).toBe('PENDING');
    await worker().process((await repository.claim(multi, f.operationId))!);
    expect(
      (
        await prisma.propertyDeletionOperation.findUniqueOrThrow({
          where: { id: f.operationId },
        })
      ).webState,
    ).toBe('SUCCEEDED');
  });
});
