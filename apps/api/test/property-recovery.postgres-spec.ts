/** Explicit user authorization: DELETE only new allowlisted fixtures in verified
 * Development. This Jest-only harness is excluded from the deployed build. */
jest.mock(
  '../src/modules/property-permanent-deletion/engine/property-deletion-execution-gate',
  () => ({ assertPropertyDeletionExecutionReleased: jest.fn() }),
);
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Test, TestingModule } from '@nestjs/testing';
import { Pool } from 'pg';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { PropertyPermanentDeletionModule } from '../src/modules/property-permanent-deletion/property-permanent-deletion.module';
import { PropertyPermanentDeletionService } from '../src/modules/property-permanent-deletion/property-permanent-deletion.service';
import { PropertyDeletionEngineService } from '../src/modules/property-permanent-deletion/engine/property-deletion-engine.service';
import { PropertyDeletionEngineRepository } from '../src/modules/property-permanent-deletion/engine/property-deletion-engine.repository';
import { assertPropertyDeletionExecutionReleased } from '../src/modules/property-permanent-deletion/engine/property-deletion-execution-gate';
import { PropertyRecoveryRepository } from '../src/modules/property-permanent-deletion/recovery/property-recovery.repository';
import { PropertyRecoveryService } from '../src/modules/property-permanent-deletion/recovery/property-recovery.service';
import {
  ObjectIdentity,
  PropertyDeletionObjectPort,
  PropertyDeletionImageCachePort,
  PublicationDestination,
} from '../src/modules/property-permanent-deletion/recovery/property-recovery.protocol';
import { PropertyWebRepository } from '../src/modules/property-permanent-deletion/web/property-web.repository';
import { PropertyWebWorker } from '../src/modules/property-permanent-deletion/web/property-web.worker';
import { PropertyWebTransport } from '../src/modules/property-permanent-deletion/web/property-web.transport';
import {
  RetirementPayload,
  webDigest,
} from '../src/modules/property-permanent-deletion/web/property-web.protocol';
import { PropertyStorageRepository } from '../src/modules/storage/property-storage.repository';
import {
  imageLocatorDigest,
  storageDigest,
} from '../src/modules/storage/property-storage.types';
import type { AuthenticatedUser } from '../src/common/types/authenticated-user.type';

describe('E3B.5 authorized new-fixture deletion; simulated storage/Web only', () => {
  const prefix = `e3b5-${randomUUID()}`,
    tenantId = `${prefix}-tenant`,
    other = `${prefix}-other`;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const allowed = new Set<string>(),
    context = new AsyncLocalStorage<string>();
  const actualGate = jest.requireActual<{
    assertPropertyDeletionExecutionReleased: () => never;
  }>(
    '../src/modules/property-permanent-deletion/engine/property-deletion-execution-gate',
  );
  let module: TestingModule,
    prisma: PrismaService,
    engine: PropertyDeletionEngineService,
    engineRepo: PropertyDeletionEngineRepository,
    authorization: PropertyPermanentDeletionService,
    repository: PropertyRecoveryRepository;
  let admin: AuthenticatedUser,
    su: AuthenticatedUser,
    serial = 0;
  let timeoutAfterDelete = false,
    webDown = false,
    cachePending = false;
  const objects = new Map<string, { generation: string; present: boolean }>();
  const deleteCalls: string[] = [];
  const backendId = storageDigest('e3b5-in-memory-backend');
  const assertFixture = (identity: ObjectIdentity) => {
    if (
      identity.tenantId !== tenantId ||
      !allowed.has(identity.propertyId) ||
      identity.backendId !== backendId
    )
      throw Error('Fixture port refused identity');
  };
  const objectPort: PropertyDeletionObjectPort = {
    inspect: async (identity: ObjectIdentity) => {
      assertFixture(identity);
      await Promise.resolve();
      const item = objects.get(identity.storageKey);
      return {
        identityDigest: webDigest(identity),
        state:
          !item || item.generation !== identity.generation
            ? 'UNKNOWN'
            : item.present
              ? 'PRESENT'
              : 'ABSENT',
        receiptDigest: storageDigest(
          `inspect:${identity.storageKey}:${item?.present}`,
        ),
        scope: 'SIMULATED' as const,
      };
    },
    deleteExact: async (identity: ObjectIdentity, key: string) => {
      assertFixture(identity);
      await Promise.resolve();
      const item = objects.get(identity.storageKey);
      if (!item || item.generation !== identity.generation)
        throw Error('Wrong generation');
      deleteCalls.push(key);
      item.present = false;
      if (timeoutAfterDelete) {
        timeoutAfterDelete = false;
        throw Error('synthetic timeout after deletion');
      }
    },
  };
  const cachePort: PropertyDeletionImageCachePort = {
    withdraw: async (
      identity: ObjectIdentity,
      destinations: PublicationDestination[],
    ) => {
      assertFixture(identity);
      await Promise.resolve();
      return {
        identityDigest: webDigest(identity),
        destinationsDigest: webDigest(destinations),
        receiptDigest: storageDigest('synthetic-cache-receipt'),
        scope: 'SIMULATED' as const,
        outcome: cachePending ? 'PENDING' : 'VERIFIED',
      };
    },
  };
  let payload: RetirementPayload;
  const transport = {
    request: async (
      _origin: string,
      path: string,
      body?: { payload: RetirementPayload; payloadDigest: string },
    ) => {
      await Promise.resolve();
      if (webDown) throw Error('synthetic Web outage');
      if (body) {
        payload = body.payload;
        if (payload.tenantId !== tenantId || !allowed.has(payload.propertyId))
          throw Error('Fixture Web refused identity');
        return {
          status: 200,
          headers: {},
          body: JSON.stringify({
            ...payload,
            payloadDigest: body.payloadDigest,
            outcome: 'INVALIDATED',
          }),
        };
      }
      return {
        status: path.startsWith('/propiedades/') ? 410 : 200,
        headers: {
          'x-property-protocol': '1',
          'x-property-site': payload.siteId,
          'x-property-deployment': 'synthetic-e3b5',
          'x-property-revision': String(payload.revision),
          'cache-control': 'no-store',
          'x-property-state': 'GONE',
        },
        body: path.startsWith('/propiedades/')
          ? 'Propiedad retirada'
          : path === '/sitemap.xml'
            ? '<urlset/>'
            : '<span data-property-publication="list"></span><span data-property-publication="featured"></span><span data-property-publication="recent"></span>',
      };
    },
  } as unknown as PropertyWebTransport;
  const recovery = () =>
    new PropertyRecoveryService(
      repository,
      objectPort,
      cachePort,
      new PropertyWebWorker(new PropertyWebRepository(prisma), transport),
    );
  beforeAll(async () => {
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
    jest
      .mocked(assertPropertyDeletionExecutionReleased)
      .mockImplementation((() => {
        if (!context.getStore() || !allowed.has(context.getStore()!))
          actualGate.assertPropertyDeletionExecutionReleased();
      }) as () => never);
    module = await Test.createTestingModule({
      imports: [PrismaModule, PropertyPermanentDeletionModule],
    }).compile();
    module.useLogger(false);
    await module.init();
    prisma = module.get(PrismaService);
    engine = module.get(PropertyDeletionEngineService);
    engineRepo = module.get(PropertyDeletionEngineRepository);
    authorization = module.get(PropertyPermanentDeletionService);
    repository = new PropertyRecoveryRepository(prisma);
    const commit = engineRepo.commitDeletion.bind(
      engineRepo,
    ) as PropertyDeletionEngineRepository['commitDeletion'];
    jest
      .spyOn(engineRepo, 'commitDeletion')
      .mockImplementation((tx, t, op, p, actor, now) => {
        if (t !== tenantId || !allowed.has(p) || context.getStore() !== p)
          actualGate.assertPropertyDeletionExecutionReleased();
        return commit(tx, t, op, p, actor, now);
      });
    await prisma.tenant.createMany({
      data: [tenantId, other].map((id) => ({
        id,
        slug: id,
        name: 'E3B.5 synthetic only',
      })),
    });
    for (const role of ['TENANT_ADMIN', 'SUPER_ADMIN'] as const) {
      const u = await prisma.user.create({
        data: {
          id: `${prefix}-${role}`,
          tenantId: role === 'SUPER_ADMIN' ? null : tenantId,
          role,
          email: `${prefix}-${role}@example.invalid`,
          name: 'Synthetic',
          firstName: 'Synthetic',
          lastName: 'E3B5',
          passwordHash: 'not-a-login-credential',
        },
      });
      const user = {
        id: u.id,
        tenantId: u.tenantId,
        role: u.role,
        email: u.email,
        name: u.name,
      };
      if (role === 'TENANT_ADMIN') admin = user;
      else su = user;
    }
    await enabled(true);
    await prisma.propertyWebSite.create({
      data: {
        id: `${prefix}-site`,
        tenantId,
        origins: ['https://synthetic-e3b5.invalid'],
        deploymentId: 'synthetic-e3b5',
        credentialRef: 'PROPERTY_WEB_E3B5_TEST_SECRET',
      },
    });
    process.env.PROPERTY_WEB_E3B5_TEST_SECRET =
      'synthetic-e3b5-secret-no-provider-credentials';
  });
  afterAll(async () => {
    try {
      if (prisma && admin) {
        timeoutAfterDelete = false;
        cachePending = false;
        webDown = false;
        for (const op of await prisma.propertyDeletionOperation.findMany({
          where: {
            tenantId,
            dbDeletedAt: { not: null },
            state: { not: 'COMPLETED' },
          },
        })) {
          if (!allowed.has(op.propertyId))
            throw Error('Unexpected non-fixture operation');
          await prisma.propertyDeletionOperation.update({
            where: { id: op.id },
            data: { recoveryLeaseUntil: null, recoveryLeaseToken: null },
          });
          await due(op.id);
          await recovery().recover(tenantId, op.id);
        }
        const remaining = await prisma.propertyDeletionOperation.findMany({
          where: {
            tenantId,
            dbDeletedAt: null,
            state: { in: ['PREPARED', 'FAILED'] },
          },
        });
        for (const op of remaining) await engine.abort(tenantId, op.id, admin);
        await enabled(false);
        await prisma.user.updateMany({
          where: { id: { in: [admin.id, su.id] } },
          data: { isActive: false },
        });
        await prisma.tenant.updateMany({
          where: { id: { in: [tenantId, other] } },
          data: { status: 'SUSPENDED' },
        });
        console.info(
          JSON.stringify({
            prefix,
            authorizedNewFixtures: [...allowed],
            remainingRoots: await prisma.property.count({
              where: { tenantId },
            }),
            completed: await prisma.propertyDeletionOperation.count({
              where: { tenantId, state: 'COMPLETED' },
            }),
            realStorageCalls: 0,
          }),
        );
      }
    } finally {
      delete process.env.PROPERTY_WEB_E3B5_TEST_SECRET;
      context.disable();
      jest.restoreAllMocks();
      if (module) await module.close();
      await pool.end();
    }
  });
  async function enabled(value: boolean) {
    const config = await authorization.getConfiguration(tenantId, su);
    if (config.enabled !== value)
      await authorization.configure(tenantId, su, {
        enabled: value,
        expectedVersion: config.version,
      });
  }
  async function fixture(retained = false) {
    const id = `${prefix}-p${++serial}`;
    allowed.add(id);
    const root = await prisma.property.create({
      data: {
        id,
        tenantId,
        createdById: admin.id,
        title: 'E3B.5 authorized synthetic fixture',
        slug: `${id}-old`,
        city: 'Synthetic',
        propertyType: 'HOUSE',
        isActive: true,
      },
    });
    await prisma.propertyContractHistoryEvidence.create({
      data: {
        tenantId,
        propertyId: id,
        origin: 'VERIFIED_NEW_IDENTITY',
        coverageFrom: root.contractHistoryTrackedSince,
        evidenceRef: `authorized-synthetic:${id}`,
        evidenceDigest: storageDigest(id),
      },
    });
    const uploads = new PropertyStorageRepository(prisma);
    for (const exclusive of retained ? [true, false] : [true]) {
      const intentId = randomUUID(),
        storageKey = `owned-v1/${intentId}.webp`,
        generation = `synthetic-${intentId}`;
      await uploads.issue({
        id: intentId,
        tenantId,
        propertyId: id,
        backendId,
        namespace: 'synthetic-bucket',
        storageKey,
        publicUrl: `https://synthetic.invalid/${storageKey}`,
        origin: 'CONTROLLED_UPLOAD',
        exclusive,
        requestKeyHash: storageDigest(intentId),
        requestHash: storageDigest(id + intentId),
        contentDigest: storageDigest('synthetic-bytes'),
        mimeType: 'image/webp',
        fileSize: 1,
      });
      await uploads.claim(tenantId, id, intentId);
      await uploads.settle(tenantId, id, intentId, {
        generation,
        receiptDigest: storageDigest(generation),
      });
      objects.set(storageKey, { generation, present: true });
    }
    if (retained)
      for (const classification of ['STATIC_DEMO', 'EXTERNAL_REFERENCE']) {
        const imageId = randomUUID(),
          storageKey = `synthetic/${imageId}`;
        await prisma.propertyImage.create({
          data: { id: imageId, tenantId, propertyId: id, storageKey },
        });
        await prisma.propertyImageProvenance.create({
          data: {
            imageId,
            tenantId,
            propertyId: id,
            classification,
            locatorDigest: imageLocatorDigest(storageKey, null),
            sourceRef: 'synthetic-e3b5',
            evidenceDigest: storageDigest(classification),
          },
        });
      }
    const listing = await prisma.propertyListing.create({
      data: { tenantId, propertyId: id, listingType: 'SALE', status: 'PAUSED' },
    });
    await prisma.propertyPrice.create({
      data: { tenantId, listingId: listing.id, amount: 1, currency: 'USD' },
    });
    await prisma.property.update({
      where: { id },
      data: { slug: id, isActive: false },
    });
    return { id, op: await engine.prepare(tenantId, id, admin, randomUUID()) };
  }
  async function execute(f: { id: string; op: { id: string } }) {
    if (!allowed.has(f.id)) throw Error('Not allowlisted');
    return context.run(f.id, () => engine.execute(tenantId, f.op.id, admin));
  }
  async function due(operationId: string) {
    await prisma.propertyDeletionOperation.updateMany({
      where: { id: operationId, tenantId, state: { not: 'COMPLETED' } },
      data: { nextAttemptAt: new Date() },
    });
    await prisma.propertyDeletionWebTask.updateMany({
      where: { tenantId, operationId, state: { in: ['PENDING', 'RETRY'] } },
      data: { nextAttemptAt: new Date() },
    });
  }
  it('keeps the real production gate unconditional and rejects foreign recovery', async () => {
    expect(() => actualGate.assertPropertyDeletionExecutionReleased()).toThrow(
      'La operación',
    );
    const f = await fixture();
    await expect(
      engine.execute(tenantId, f.op.id, admin),
    ).rejects.toMatchObject({ code: 'E3_NOT_READY' });
    expect(await recovery().recover(other, f.op.id)).toBe('IDLE');
    expect(await prisma.property.count({ where: { id: f.id } })).toBe(1);
    await engine.abort(tenantId, f.op.id, admin);
  });
  it('commits root/tree retirement, tombstones/outbox/audit atomically and completes only after storage/cache/Web proofs', async () => {
    const f = await fixture(true),
      before = deleteCalls.length;
    await execute(f);
    expect(await prisma.property.count({ where: { id: f.id } })).toBe(0);
    expect(
      await prisma.propertyImage.count({ where: { propertyId: f.id } }),
    ).toBe(0);
    expect(
      await prisma.propertyListing.count({ where: { propertyId: f.id } }),
    ).toBe(0);
    expect(
      await prisma.propertyIdentityReservation.count({
        where: { tenantId, logicalPropertyId: f.id, state: 'RETIRED' },
      }),
    ).toBe(3);
    expect(
      await prisma.propertyDeletionWebTask.count({
        where: { tenantId, operationId: f.op.id },
      }),
    ).toBe(1);
    expect(await recovery().recover(tenantId, f.op.id)).toBe('COMPLETED');
    expect(deleteCalls.length - before).toBe(1);
    expect(await recovery().recover(tenantId, f.op.id)).toBe('IDLE');
    expect(
      await prisma.propertyDeletionEvent.count({
        where: { operationId: f.op.id, type: 'DB_DELETED' },
      }),
    ).toBe(1);
    expect(
      await prisma.propertyDeletionEvent.count({
        where: { operationId: f.op.id, type: 'COMPLETED' },
      }),
    ).toBe(1);
    expect(
      await prisma.propertyDeletionResource.count({
        where: { operationId: f.op.id, cleanupState: 'SUCCEEDED' },
      }),
    ).toBe(4);
  });
  it('rolls back DELETE and its outbox/retirement when final transactional audit fails', async () => {
    const f = await fixture();
    const original = engineRepo.event.bind(
      engineRepo,
    ) as PropertyDeletionEngineRepository['event'];
    const spy = jest
      .spyOn(engineRepo, 'event')
      .mockImplementation((...args) => {
        if (args[3] === 'DB_DELETED' && args[4] === f.op.id)
          throw Error('synthetic crash before commit');
        return original(...args);
      });
    await expect(execute(f)).rejects.toMatchObject({
      code: 'TRANSACTION_FAILED',
    });
    spy.mockRestore();
    expect(await prisma.property.count({ where: { id: f.id } })).toBe(1);
    expect(
      await prisma.propertyImage.count({ where: { propertyId: f.id } }),
    ).toBe(1);
    expect(
      await prisma.propertyDeletionWebTask.count({
        where: { operationId: f.op.id },
      }),
    ).toBe(0);
    expect(
      await prisma.propertyIdentityReservation.count({
        where: { logicalPropertyId: f.id, state: 'RETIRED' },
      }),
    ).toBe(0);
    await due(f.op.id);
    await engine.retry(tenantId, f.op.id, admin);
    await execute(f);
    expect(await recovery().recover(tenantId, f.op.id)).toBe('COMPLETED');
  });
  it('restarts after ambiguous DELETE without repeating it, retaining per-resource evidence', async () => {
    const f = await fixture();
    await execute(f);
    const before = deleteCalls.length;
    timeoutAfterDelete = true;
    expect(await recovery().recover(tenantId, f.op.id)).toBe('PENDING');
    expect(
      (
        await prisma.propertyDeletionOperation.findUniqueOrThrow({
          where: { id: f.op.id },
        })
      ).state,
    ).toBe('FAILED');
    await due(f.op.id);
    repository = new PropertyRecoveryRepository(prisma);
    expect(await recovery().recover(tenantId, f.op.id)).toBe('COMPLETED');
    expect(deleteCalls.length - before).toBe(1);
  });
  it('keeps image-cache and Web outages pending and resumes without duplicate storage deletion', async () => {
    const f = await fixture();
    await execute(f);
    const before = deleteCalls.length;
    cachePending = true;
    expect(await recovery().recover(tenantId, f.op.id)).toBe('PENDING');
    expect(
      (
        await prisma.propertyDeletionOperation.findUniqueOrThrow({
          where: { id: f.op.id },
        })
      ).recoveryError,
    ).toBe('CACHE_PENDING');
    cachePending = false;
    webDown = true;
    await due(f.op.id);
    expect(await recovery().recover(tenantId, f.op.id)).toBe('PENDING');
    const op = await prisma.propertyDeletionOperation.findUniqueOrThrow({
      where: { id: f.op.id },
    });
    expect(op.storageState).toBe('SUCCEEDED');
    expect(op.recoveryError).toBe('WEB_PENDING');
    expect(op.completedAt).toBeNull();
    webDown = false;
    await due(f.op.id);
    expect(await recovery().recover(tenantId, f.op.id)).toBe('COMPLETED');
    expect(deleteCalls.length - before).toBe(1);
  });
  it('serializes duplicate execution and fences duplicate/expired recovery workers', async () => {
    const f = await fixture();
    await Promise.all([execute(f), execute(f)]);
    expect(
      await prisma.propertyDeletionEvent.count({
        where: { operationId: f.op.id, type: 'DB_DELETED' },
      }),
    ).toBe(1);
    const claims = await Promise.all([
      repository.claim(tenantId, f.op.id),
      new PropertyRecoveryRepository(prisma).claim(tenantId, f.op.id),
    ]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    const old = claims.find(Boolean)!;
    await prisma.propertyDeletionOperation.update({
      where: { id: f.op.id },
      data: { recoveryLeaseUntil: new Date(0) },
    });
    const fresh = (await repository.claim(tenantId, f.op.id))!;
    expect(fresh.recoveryLeaseToken).not.toBe(old.recoveryLeaseToken);
    await expect(repository.heartbeat(old)).rejects.toThrow('LEASE_LOST');
    await expect(repository.finish(old)).rejects.toThrow('LEASE_LOST');
    await prisma.propertyDeletionOperation.update({
      where: { id: f.op.id },
      data: { recoveryLeaseUntil: new Date(0) },
    });
    expect(await recovery().recover(tenantId, f.op.id)).toBe('COMPLETED');
  });
  it('revalidates revocation before commit, but completes technical work after revocation', async () => {
    const f = await fixture();
    await enabled(false);
    await expect(execute(f)).rejects.toMatchObject({
      code: 'CAPABILITY_DISABLED',
    });
    expect(await prisma.property.count({ where: { id: f.id } })).toBe(1);
    await enabled(true);
    await execute(f);
    await enabled(false);
    expect(await recovery().recover(tenantId, f.op.id)).toBe('COMPLETED');
    await enabled(true);
  });
  it('blocks restore, new contract and upload racing the authorized fixture commit', async () => {
    const f = await fixture();
    const intent = randomUUID();
    const outcomes = await Promise.allSettled([
      execute(f),
      prisma.property.update({ where: { id: f.id }, data: { isActive: true } }),
      prisma.rentalContract.create({
        data: {
          tenantId,
          propertyId: f.id,
          internalNumber: `ALQ-${String(++serial).padStart(6, '0')}`,
          status: 'DRAFT',
          startsOn: new Date('2026-01-01'),
          propertyAddressSnapshot: 'E3B.5 synthetic race',
        },
      }),
      new PropertyStorageRepository(prisma).issue({
        id: intent,
        tenantId,
        propertyId: f.id,
        backendId,
        namespace: 'synthetic-bucket',
        storageKey: `owned-v1/${intent}.webp`,
        publicUrl: `https://synthetic.invalid/${intent}`,
        origin: 'CONTROLLED_UPLOAD',
        requestKeyHash: storageDigest(intent),
        requestHash: storageDigest(intent),
        mimeType: 'image/webp',
      }),
    ]);
    expect(
      outcomes.slice(1).every((result) => result.status === 'rejected'),
    ).toBe(true);
    if (outcomes[0].status === 'rejected') {
      await due(f.op.id);
      await engine.retry(tenantId, f.op.id, admin);
      await execute(f);
    }
    expect(
      await prisma.rentalContract.count({ where: { propertyId: f.id } }),
    ).toBe(0);
    expect(
      await prisma.storageUploadIntent.count({ where: { id: intent } }),
    ).toBe(0);
    expect(await recovery().recover(tenantId, f.op.id)).toBe('COMPLETED');
  });
  it('freezes post-commit identity/manifest and completed receipts, preventing identity reuse', async () => {
    const f = await fixture();
    await execute(f);
    await expect(
      prisma.propertyDeletionOperation.update({
        where: { id: f.op.id },
        data: { manifestHash: 'forged' },
      }),
    ).rejects.toThrow('PROPERTY_RECOVERY_SNAPSHOT_IMMUTABLE');
    await expect(
      prisma.propertyDeletionResource.create({
        data: {
          tenantId,
          operationId: f.op.id,
          imageId: 'forged-late-resource',
          storageKey: 'forged',
        },
      }),
    ).rejects.toThrow('PROPERTY_RECOVERY_RESOURCE_SET_FROZEN');
    await expect(
      prisma.property.create({
        data: {
          id: f.id,
          tenantId,
          createdById: admin.id,
          title: 'Forbidden recreation',
          slug: f.id,
          city: 'Synthetic',
          propertyType: 'HOUSE',
        },
      }),
    ).rejects.toThrow();
    expect(await recovery().recover(tenantId, f.op.id)).toBe('COMPLETED');
    const r = await prisma.propertyDeletionResource.findFirstOrThrow({
      where: { operationId: f.op.id },
    });
    await expect(
      prisma.propertyDeletionResource.update({
        where: { id: r.id },
        data: { cleanupEvidence: { forged: true } },
      }),
    ).rejects.toThrow('PROPERTY_RECOVERY_RESOURCE_IMMUTABLE');
    await expect(
      prisma.propertyDeletionOperation.update({
        where: { id: f.op.id },
        data: { state: 'STORAGE_PENDING', completedAt: null },
      }),
    ).rejects.toThrow('PROPERTY_RECOVERY_COMPLETED_IMMUTABLE');
  });
});
