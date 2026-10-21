import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Pool } from 'pg';
import { UserRole } from '../generated/prisma/client';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { OrganizationModule } from '../src/modules/organization/organization.module';
import { PropertyPermanentDeletionModule } from '../src/modules/property-permanent-deletion/property-permanent-deletion.module';
import { PropertyDeletionEngineService } from '../src/modules/property-permanent-deletion/engine/property-deletion-engine.service';
import { PropertyImageModule } from '../src/modules/property-image/property-image.module';
import { S3CompatibleStorageService } from '../src/modules/storage/services/s3-compatible-storage.service';
import { storageDigest } from '../src/modules/storage/property-storage.types';
import type {
  PropertyDeletionConfigurationDto,
  PropertyDeletionEligibilityDto,
} from '../src/modules/property-permanent-deletion/dto/property-permanent-deletion.dto';

describe('E1 — development PostgreSQL and real HTTP authorization', () => {
  const prefix = `e1-${randomUUID()}`;
  const tenantId = `${prefix}-tenant`;
  const otherTenantId = `${prefix}-other`;
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
  });
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixturesCreated = false;
  const cookies: Record<string, string> = {};
  const controlledStorage = {
    describeBackend: () => ({
      backendId: 'e3b2-http-simulated',
      namespace: 'simulated-only',
    }),
    getPublicUrl: (key: string) => `https://storage.invalid/${key}`,
    putCreateOnly: jest.fn((key: string, bytes: Buffer) =>
      Promise.resolve({
        backendId: 'e3b2-http-simulated',
        namespace: 'simulated-only',
        storageKey: key,
        contentDigest: storageDigest(bytes),
        createOnly: true as const,
        generation: `immutable:${key}`,
        receiptDigest: storageDigest(`receipt:${key}`),
      }),
    ),
    deleteObject: jest.fn(() => {
      throw new Error('NO STORAGE DELETES');
    }),
  };
  const platformPath = `/platform/tenants/${tenantId}/property-permanent-deletion`;
  const capabilityPath = '/properties/permanent-deletion-capability';
  const eligibilityPath = (suffix = 'archived') =>
    `/properties/${prefix}-${suffix}/permanent-deletion-eligibility`;
  const config = (response: { body: unknown }) =>
    response.body as PropertyDeletionConfigurationDto;
  const eligibility = (response: { body: unknown }) =>
    response.body as PropertyDeletionEligibilityDto;

  beforeAll(async () => {
    const identity = await pool.query<Record<string, string>>(`SELECT
      current_setting('neon.project_id') AS project,
      current_setting('neon.branch_id') AS branch,
      current_setting('neon.endpoint_id') AS endpoint, current_database() AS database`);
    expect(identity.rows[0]).toEqual({
      project: 'square-lab-71259415',
      branch: 'br-hidden-mud-ach3itrr',
      endpoint: 'ep-super-glade-ac3ywgv7',
      database: 'neondb',
    });
    // Nothing is initialized or written before the live identity assertion.
    Object.assign(process.env, {
      STORAGE_ENDPOINT: 'https://storage.invalid',
      STORAGE_BUCKET: 'simulated-only',
      STORAGE_PUBLIC_URL: 'https://storage.invalid',
      STORAGE_ACCESS_KEY_ID: 'synthetic',
      STORAGE_SECRET_ACCESS_KEY: 'synthetic',
    });
    const module = await Test.createTestingModule({
      imports: [
        PrismaModule,
        PropertyPermanentDeletionModule,
        OrganizationModule,
        PropertyImageModule,
      ],
    })
      .overrideProvider(S3CompatibleStorageService)
      .useValue(controlledStorage)
      .compile();
    app = module.createNestApplication<INestApplication<App>>({
      logger: false,
    });
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
    const auth = app.get(AuthService);
    await prisma.$transaction(async (tx) => {
      await tx.tenant.createMany({
        data: [tenantId, otherTenantId].map((id) => ({
          id,
          name: 'E1 synthetic authorization test',
          slug: id,
        })),
      });
      for (const role of Object.values(UserRole)) {
        const user = await tx.user.create({
          data: {
            id: `${prefix}-${role}`,
            tenantId: role === 'SUPER_ADMIN' ? null : tenantId,
            firstName: 'E1',
            lastName: role,
            name: `E1 ${role}`,
            email: `${prefix}-${role}@example.invalid`,
            passwordHash: 'not-a-login-credential',
            role,
          },
        });
        cookies[role] =
          `access_token=${auth.signToken(auth.toAuthenticatedUser(user))}`;
      }
      const otherUser = await tx.user.create({
        data: {
          id: `${prefix}-other-admin`,
          tenantId: otherTenantId,
          role: 'TENANT_ADMIN',
          firstName: 'E1',
          lastName: 'Other',
          name: 'E1 Other',
          email: `${prefix}-other@example.invalid`,
          passwordHash: 'not-a-login-credential',
        },
      });
      cookies.other = `access_token=${auth.signToken(auth.toAuthenticatedUser(otherUser))}`;
      for (const suffix of [
        'archived',
        'active',
        'DRAFT',
        'ACTIVE',
        'ENDED',
        'CANCELLED',
        'cross-tenant',
      ]) {
        await tx.property.create({
          data: {
            id: `${prefix}-${suffix}`,
            tenantId,
            createdById: `${prefix}-TENANT_ADMIN`,
            title: 'E1 synthetic fixture',
            slug: `${prefix}-${suffix === suffix.toUpperCase() ? 'contract-' : ''}${suffix.toLowerCase()}`,
            propertyType: 'HOUSE',
            city: 'Synthetic',
            isActive: suffix === 'active',
          },
        });
      }
      let contractNumber = 0;
      for (const status of ['DRAFT', 'ACTIVE', 'ENDED', 'CANCELLED'] as const) {
        await tx.rentalContract.create({
          data: {
            tenantId,
            propertyId: `${prefix}-${status}`,
            internalNumber: `ALQ-${String(++contractNumber).padStart(6, '0')}`,
            propertyAddressSnapshot: 'Synthetic E1 fixture',
            startsOn: new Date('2026-01-01'),
            status,
          },
        });
      }
    });
    fixturesCreated = true;
  });

  async function setEnabled(enabled: boolean) {
    const current = await request(app.getHttpServer())
      .get(platformPath)
      .set('Cookie', cookies.SUPER_ADMIN)
      .expect(200);
    return request(app.getHttpServer())
      .patch(platformPath)
      .set('Cookie', cookies.SUPER_ADMIN)
      .send({ enabled, expectedVersion: config(current).version })
      .expect(200);
  }

  beforeEach(async () => {
    if (fixturesCreated) await setEnabled(false);
  });

  afterAll(async () => {
    // Preserve all fixtures: no DELETE, image operation or modification of existing business data.
    try {
      if (fixturesCreated) {
        const actor = app.get(AuthService).toAuthenticatedUser(
          await prisma.user.findUniqueOrThrow({
            where: { id: `${prefix}-TENANT_ADMIN` },
          }),
        );
        const prepared = await prisma.propertyDeletionOperation.findMany({
          where: {
            tenantId,
            dbDeletedAt: null,
            state: { in: ['PREPARED', 'FAILED'] },
          },
        });
        for (const operation of prepared)
          await app
            .get(PropertyDeletionEngineService)
            .abort(tenantId, operation.id, actor);
        await setEnabled(false);
        await prisma.user.updateMany({
          where: { id: { startsWith: prefix } },
          data: { isActive: false },
        });
        await prisma.tenant.updateMany({
          where: { id: { in: [tenantId, otherTenantId] } },
          data: { status: 'SUSPENDED' },
        });
        console.info(`E1 synthetic fixtures preserved and disabled: ${prefix}`);
      }
    } finally {
      if (app) await app.close();
      await pool.end();
    }
  });

  it('defaults absent settings OFF and requires authentication', async () => {
    await request(app.getHttpServer()).get(capabilityPath).expect(401);
    const response = await request(app.getHttpServer())
      .get(capabilityPath)
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(200);
    expect(response.body).toMatchObject({
      enabled: false,
      effective: false,
      roleAllowed: true,
      executionAvailable: false,
    });
    expect(response.headers['cache-control']).toBe('private, no-store');
    const preview = await request(app.getHttpServer())
      .get(eligibilityPath())
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(200);
    expect(eligibility(preview).reasons).toEqual(['CAPABILITY_DISABLED']);
  });

  it('E4 review is private, tenant-scoped and never prepares an operation', async () => {
    const path = `/properties/${prefix}-archived/permanent-deletion-review`;
    await request(app.getHttpServer()).get(path).expect(401);
    await request(app.getHttpServer())
      .get(path)
      .set('Cookie', cookies.other)
      .expect(404);
    for (const role of ['SUPER_ADMIN', 'MANAGER', 'AGENT', 'COLLABORATOR'])
      await request(app.getHttpServer())
        .get(path)
        .set('Cookie', cookies[role])
        .set('X-Tenant-Id', tenantId)
        .expect(403);
    const before = await prisma.propertyDeletionOperation.count({
      where: { tenantId },
    });
    const result = await request(app.getHttpServer())
      .get(path)
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(200);
    expect(result.headers['cache-control']).toBe('private, no-store');
    expect(result.body).toMatchObject({
      eligible: false,
      executionAvailable: false,
      executionBlock: 'E3_NOT_READY',
      latestOperation: null,
    });
    expect((result.body as { reasons: string[] }).reasons).toEqual(
      expect.arrayContaining([
        'CAPABILITY_DISABLED',
        'HISTORY_UNVERIFIED',
        'WEB_UNVERIFIED',
      ]),
    );
    expect(
      await prisma.propertyDeletionOperation.count({ where: { tenantId } }),
    ).toBe(before);
    expect(
      (
        await prisma.property.findUniqueOrThrow({
          where: { id: `${prefix}-archived` },
        })
      ).pendingDeletionOperationId,
    ).toBeNull();
  });

  it('E4 review reports history and unknown ownership without leaking physical locators', async () => {
    await setEnabled(true);
    const id = `${prefix}-DRAFT`;
    await prisma.propertyImage.create({
      data: {
        tenantId,
        propertyId: id,
        storageKey: `synthetic/${prefix}/unknown.webp`,
        url: 'https://synthetic.invalid/private',
      },
    });
    const result = await request(app.getHttpServer())
      .get(`/properties/${id}/permanent-deletion-review`)
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(200);
    expect((result.body as { reasons: string[] }).reasons).toEqual(
      expect.arrayContaining([
        'HAS_LINKED_CONTRACTS',
        'HISTORICAL_CONTRACTS',
        'OWNERSHIP_UNVERIFIED',
      ]),
    );
    expect(JSON.stringify(result.body)).not.toMatch(
      /private|storageKey|manifestHash/,
    );
  });

  it('E4 informative approval remains blocked and exposes operation status after revocation', async () => {
    await setEnabled(true);
    const id = `${prefix}-review-clear`;
    const root = await prisma.property.create({
      data: {
        id,
        tenantId,
        createdById: `${prefix}-TENANT_ADMIN`,
        title: 'E4 synthetic review only',
        slug: id,
        propertyType: 'HOUSE',
        city: 'Synthetic',
        isActive: false,
      },
    });
    await prisma.propertyContractHistoryEvidence.create({
      data: {
        tenantId,
        propertyId: id,
        origin: 'VERIFIED_NEW_IDENTITY',
        coverageFrom: root.contractHistoryTrackedSince,
        evidenceRef: `synthetic:${id}`,
        evidenceDigest: storageDigest(id),
      },
    });
    await prisma.propertyWebSite.create({
      data: {
        id: `${prefix}-site`,
        tenantId,
        origins: ['https://synthetic-e4.invalid'],
        deploymentId: 'synthetic-e4',
        credentialRef: 'PROPERTY_WEB_E4_SYNTHETIC',
      },
    });
    const result = await request(app.getHttpServer())
      .get(`/properties/${id}/permanent-deletion-review`)
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(200);
    expect(result.body).toMatchObject({
      eligible: true,
      reasons: [],
      executionAvailable: false,
    });
    const op = await prisma.propertyDeletionOperation.create({
      data: {
        tenantId,
        propertyId: id,
        actorUserId: `${prefix}-TENANT_ADMIN`,
        idempotencyKeyHash: storageDigest(id),
        requestHash: storageDigest(id),
        manifest: { synthetic: true },
        manifestHash: storageDigest(id),
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    await setEnabled(false);
    const path = `/properties/permanent-deletion-operations/${op.id}`;
    await request(app.getHttpServer())
      .get(path)
      .set('Cookie', cookies.other)
      .expect(404);
    await request(app.getHttpServer())
      .get(path)
      .set('Cookie', cookies.MANAGER)
      .expect(403);
    const status = await request(app.getHttpServer())
      .get(path)
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(200);
    expect(status.body).toMatchObject({
      id: op.id,
      state: 'PREPARED',
      executionAvailable: false,
    });
    expect(JSON.stringify(status.body)).not.toContain('manifest');
    await prisma.propertyDeletionOperation.update({
      where: { id: op.id },
      data: { state: 'ABORTED' },
    });
  });

  it('prepares a synthetic request over HTTP with strong confirmation, idempotency and safe abort', async () => {
    const id = `${prefix}-request`;
    const path = `/properties/${id}/permanent-deletion-request`;
    const root = await prisma.property.create({
      data: {
        id,
        tenantId,
        createdById: `${prefix}-TENANT_ADMIN`,
        title: 'Synthetic request',
        slug: id,
        propertyType: 'HOUSE',
        city: 'Synthetic',
        isActive: false,
      },
    });
    await prisma.propertyContractHistoryEvidence.create({
      data: {
        tenantId,
        propertyId: id,
        origin: 'VERIFIED_NEW_IDENTITY',
        coverageFrom: root.contractHistoryTrackedSince,
        evidenceRef: `synthetic:${id}`,
        evidenceDigest: storageDigest(id),
      },
    });
    const body = { confirmation: 'ELIMINAR', idempotencyKey: randomUUID() };
    await request(app.getHttpServer()).post(path).send(body).expect(401);
    for (const role of ['SUPER_ADMIN', 'MANAGER', 'AGENT', 'COLLABORATOR'])
      await request(app.getHttpServer())
        .post(path)
        .set('Cookie', cookies[role])
        .set('X-Tenant-Id', tenantId)
        .send(body)
        .expect(403);
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookies.TENANT_ADMIN)
      .send(body)
      .expect(409);
    await setEnabled(true);
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookies.other)
      .send(body)
      .expect(409);
    expect(
      await prisma.propertyDeletionOperation.count({
        where: { tenantId: otherTenantId },
      }),
    ).toBe(0);
    for (const confirmation of ['eliminar', '', 'ELIMINAR ', 'ELIMINAR\n'])
      await request(app.getHttpServer())
        .post(path)
        .set('Cookie', cookies.TENANT_ADMIN)
        .send({ ...body, confirmation })
        .expect(400);
    expect(
      await prisma.propertyDeletionOperation.count({
        where: { tenantId, propertyId: id },
      }),
    ).toBe(0);
    const first = await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookies.TENANT_ADMIN)
      .send(body)
      .expect(201);
    expect(first.headers['cache-control']).toBe('private, no-store');
    expect(first.body).toMatchObject({
      state: 'PREPARED',
      dbDeletedAt: null,
      executionAvailable: false,
    });
    const replay = await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookies.TENANT_ADMIN)
      .send(body)
      .expect(201);
    const firstOperation = first.body as { id: string; attemptCount: number };
    expect((replay.body as { id: string }).id).toBe(firstOperation.id);
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookies.TENANT_ADMIN)
      .send({ ...body, idempotencyKey: randomUUID() })
      .expect(409);
    const opPath = `/properties/permanent-deletion-operations/${firstOperation.id}`;
    const executePath = `${opPath}/execute`;
    const secondAdmin = await prisma.user.create({
      data: {
        id: `${prefix}-second-admin`,
        tenantId,
        role: 'TENANT_ADMIN',
        firstName: 'Synthetic',
        lastName: 'Second',
        name: 'Synthetic Second',
        email: `${prefix}-second-admin@example.invalid`,
        passwordHash: 'not-a-login-credential',
      },
    });
    const auth = app.get(AuthService);
    await request(app.getHttpServer())
      .post(executePath)
      .set(
        'Cookie',
        `access_token=${auth.signToken(auth.toAuthenticatedUser(secondAdmin))}`,
      )
      .send({ confirmation: 'ELIMINAR' })
      .expect(403);
    await request(app.getHttpServer())
      .post(executePath)
      .send({ confirmation: 'ELIMINAR' })
      .expect(401);
    for (const role of ['SUPER_ADMIN', 'MANAGER', 'AGENT', 'COLLABORATOR'])
      await request(app.getHttpServer())
        .post(executePath)
        .set('Cookie', cookies[role])
        .set('X-Tenant-Id', tenantId)
        .send({ confirmation: 'ELIMINAR' })
        .expect(403);
    await request(app.getHttpServer())
      .post(executePath)
      .set('Cookie', cookies.other)
      .send({ confirmation: 'ELIMINAR' })
      .expect(404);
    for (const confirmation of [undefined, '', 'ELIMINAR ', 'ELIMINAR\n'])
      await request(app.getHttpServer())
        .post(executePath)
        .set('Cookie', cookies.TENANT_ADMIN)
        .send({ confirmation })
        .expect(400);
    for (let attempt = 0; attempt < 2; attempt++) {
      const blocked = await request(app.getHttpServer())
        .post(executePath)
        .set('Cookie', cookies.TENANT_ADMIN)
        .send({ confirmation: 'ELIMINAR' })
        .expect(409);
      expect(blocked.body).toMatchObject({ code: 'E3_NOT_READY' });
    }
    const state = await request(app.getHttpServer())
      .get(opPath)
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(200);
    expect(state.body).toMatchObject({
      state: 'PREPARED',
      dbDeletedAt: null,
      errorCode: 'E3_NOT_READY',
      attemptCount: firstOperation.attemptCount + 2,
    });
    expect(
      await prisma.propertyDeletionEvent.count({
        where: {
          tenantId,
          operationId: firstOperation.id,
          type: 'EXECUTION_BLOCKED',
        },
      }),
    ).toBe(2);
    await request(app.getHttpServer())
      .post(`${opPath}/abort`)
      .set('Cookie', cookies.other)
      .expect(404);
    await request(app.getHttpServer())
      .post(`${opPath}/abort`)
      .set('Cookie', cookies.MANAGER)
      .expect(403);
    await setEnabled(false);
    const revoked = await request(app.getHttpServer())
      .post(executePath)
      .set('Cookie', cookies.TENANT_ADMIN)
      .send({ confirmation: 'ELIMINAR' })
      .expect(409);
    expect(revoked.body).toMatchObject({ code: 'CAPABILITY_DISABLED' });
    const aborted = await request(app.getHttpServer())
      .post(`${opPath}/abort`)
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(201);
    expect(aborted.body).toMatchObject({ state: 'ABORTED', dbDeletedAt: null });
    expect(
      (await prisma.property.findUniqueOrThrow({ where: { id } }))
        .pendingDeletionOperationId,
    ).toBeNull();
    expect(await prisma.property.count({ where: { id, tenantId } })).toBe(1);
    expect(controlledStorage.deleteObject).not.toHaveBeenCalled();
  });

  it('rejects HTTP preparation of active, contract-linked and unverified synthetic roots', async () => {
    await setEnabled(true);
    const body = { confirmation: 'ELIMINAR', idempotencyKey: randomUUID() };
    for (const [id, code] of [
      [`${prefix}-active`, 'PROPERTY_ACTIVE'],
      [`${prefix}-DRAFT`, 'HAS_LINKED_CONTRACTS'],
      [`${prefix}-archived`, 'HISTORY_UNVERIFIED'],
    ]) {
      const result = await request(app.getHttpServer())
        .post(`/properties/${id}/permanent-deletion-request`)
        .set('Cookie', cookies.TENANT_ADMIN)
        .send({ ...body, idempotencyKey: randomUUID() })
        .expect(409);
      expect((result.body as { code: string }).code).toBe(code);
      expect(
        await prisma.propertyDeletionOperation.count({
          where: { tenantId, propertyId: id },
        }),
      ).toBe(0);
    }
  });

  it('allows SU configuration without selected tenant, audits and revokes', async () => {
    const response = await setEnabled(true);
    const event = await prisma.propertyDeletionCapabilityEvent.findUnique({
      where: {
        tenantId_version: { tenantId, version: config(response).version },
      },
    });
    expect(event).toMatchObject({
      actorUserId: `${prefix}-SUPER_ADMIN`,
      previousEnabled: false,
      enabled: true,
    });
    const first = await request(app.getHttpServer())
      .get(eligibilityPath())
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(200);
    expect(eligibility(first)).toMatchObject({
      eligible: true,
      executionAvailable: false,
    });
    await setEnabled(false);
    const second = await request(app.getHttpServer())
      .get(eligibilityPath())
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(200);
    expect(eligibility(second)).toMatchObject({
      eligible: false,
      reasons: ['CAPABILITY_DISABLED'],
    });
    expect(eligibility(second).capabilityVersion).toBeGreaterThan(
      eligibility(first).capabilityVersion,
    );
  });

  it.each(['Propietario', 'Administrador'])(
    'allows %s represented by TENANT_ADMIN, for archived property only',
    async () => {
      await setEnabled(true);
      const archived = await request(app.getHttpServer())
        .get(eligibilityPath())
        .set('Cookie', cookies.TENANT_ADMIN)
        .expect(200);
      expect(eligibility(archived).eligible).toBe(true);
      const active = await request(app.getHttpServer())
        .get(eligibilityPath('active'))
        .set('Cookie', cookies.TENANT_ADMIN)
        .expect(200);
      expect(eligibility(active)).toMatchObject({
        eligible: false,
        reasons: ['PROPERTY_ACTIVE'],
      });
    },
  );

  it.each(['MANAGER', 'AGENT', 'COLLABORATOR'])(
    'denies %s even with capability ON and forged permission',
    async (role) => {
      await setEnabled(true);
      await request(app.getHttpServer())
        .get(eligibilityPath())
        .set('Cookie', cookies[role])
        .set('X-Permissions', 'property.permanent_delete')
        .expect(403);
      const effective = await request(app.getHttpServer())
        .get(capabilityPath)
        .set('Cookie', cookies[role])
        .expect(200);
      expect(effective.body).toMatchObject({
        enabled: true,
        effective: false,
        roleAllowed: false,
      });
    },
  );

  it.each(['TENANT_ADMIN', 'MANAGER', 'AGENT', 'COLLABORATOR'])(
    'denies configuration writes by %s',
    async (role) => {
      await request(app.getHttpServer())
        .patch(platformPath)
        .set('Cookie', cookies[role])
        .send({ enabled: true, expectedVersion: 0 })
        .expect(403);
      await request(app.getHttpServer())
        .get(platformPath)
        .set('Cookie', cookies[role])
        .expect(403);
    },
  );

  it('denies SU operational authorization with and without tenant', async () => {
    await setEnabled(true);
    await request(app.getHttpServer())
      .get(capabilityPath)
      .set('Cookie', cookies.SUPER_ADMIN)
      .expect(400);
    await request(app.getHttpServer())
      .get(eligibilityPath())
      .set('Cookie', cookies.SUPER_ADMIN)
      .set('X-Tenant-Id', tenantId)
      .expect(403);
    const effective = await request(app.getHttpServer())
      .get(capabilityPath)
      .set('Cookie', cookies.SUPER_ADMIN)
      .set('X-Tenant-Id', tenantId)
      .expect(200);
    expect(effective.body).toMatchObject({
      effective: false,
      roleAllowed: false,
    });
  });

  it('ignores tenant spoofing for ordinary users and hides foreign property', async () => {
    await setEnabled(true);
    await request(app.getHttpServer())
      .get(eligibilityPath())
      .set('Cookie', cookies.other)
      .set('X-Tenant-Id', tenantId)
      .expect(404);
    const result = await request(app.getHttpServer())
      .get(capabilityPath)
      .set('Cookie', cookies.TENANT_ADMIN)
      .set('X-Tenant-Id', otherTenantId)
      .expect(200);
    expect(result.body).toMatchObject({ tenantId, effective: true });
  });

  it.each(['DRAFT', 'ACTIVE', 'ENDED', 'CANCELLED'])(
    'blocks linked contract %s without exposing contract data',
    async (suffix) => {
      await setEnabled(true);
      const result = await request(app.getHttpServer())
        .get(eligibilityPath(suffix))
        .set('Cookie', cookies.TENANT_ADMIN)
        .expect(200);
      expect(eligibility(result)).toMatchObject({
        eligible: false,
        reasons: ['HAS_LINKED_CONTRACTS'],
      });
      expect(JSON.stringify(result.body)).not.toContain(
        'propertyAddressSnapshot',
      );
    },
  );

  it('rejects cross-tenant fixture creation/reassignment and hides the foreign root over HTTP', async () => {
    await expect(
      prisma.rentalContract.create({
        data: {
          tenantId: otherTenantId,
          propertyId: `${prefix}-cross-tenant`,
          internalNumber: 'ALQ-000001',
          propertyAddressSnapshot: 'Synthetic rejected integrity fixture',
          startsOn: new Date('2026-01-01'),
        },
      }),
    ).rejects.toThrow('RENTAL_CONTRACT_PROPERTY_TENANT_MISMATCH');
    const own = await prisma.rentalContract.findFirstOrThrow({
      where: { tenantId, propertyId: `${prefix}-DRAFT` },
    });
    await expect(
      prisma.rentalContract.update({
        where: { id: own.id },
        data: { tenantId: otherTenantId },
      }),
    ).rejects.toThrow('RENTAL_CONTRACT_PROPERTY_TENANT_MISMATCH');
    expect(
      (await prisma.rentalContract.findUniqueOrThrow({ where: { id: own.id } }))
        .tenantId,
    ).toBe(tenantId);
    expect(
      await prisma.rentalContract.count({
        where: { propertyId: `${prefix}-cross-tenant` },
      }),
    ).toBe(0);
    await request(app.getHttpServer())
      .get(eligibilityPath('cross-tenant'))
      .set('Cookie', cookies.other)
      .set('X-Tenant-Id', tenantId)
      .expect(404);
  });

  it('rejects mass assignment through organization and malformed platform payloads', async () => {
    await request(app.getHttpServer())
      .patch('/organization')
      .set('Cookie', cookies.TENANT_ADMIN)
      .send({ propertyPermanentDeleteEnabled: true })
      .expect(400);
    for (const body of [
      { enabled: 'true', expectedVersion: 0 },
      { enabled: true },
      { enabled: true, expectedVersion: -1 },
      { enabled: true, expectedVersion: 0, tenantId: otherTenantId },
    ]) {
      await request(app.getHttpServer())
        .patch(platformPath)
        .set('Cookie', cookies.SUPER_ADMIN)
        .send(body)
        .expect(400);
    }
  });

  it('serializes competing configuration writes with one winner and one event', async () => {
    const current = await request(app.getHttpServer())
      .get(platformPath)
      .set('Cookie', cookies.SUPER_ADMIN)
      .expect(200);
    const version = config(current).version;
    const results = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer())
          .patch(platformPath)
          .set('Cookie', cookies.SUPER_ADMIN)
          .send({ enabled: true, expectedVersion: version }),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(
      await prisma.propertyDeletionCapabilityEvent.count({
        where: { tenantId, version: version + 1 },
      }),
    ).toBe(1);
    const same = await setEnabled(true);
    expect(config(same).version).toBe(version + 1);
  });

  it('rechecks persisted role, active user and tenant rather than stale JWT', async () => {
    await setEnabled(true);
    const id = `${prefix}-TENANT_ADMIN`;
    try {
      await prisma.user.update({ where: { id }, data: { role: 'MANAGER' } });
      await request(app.getHttpServer())
        .get(eligibilityPath())
        .set('Cookie', cookies.TENANT_ADMIN)
        .expect(403);
      await prisma.user.update({
        where: { id },
        data: { role: 'TENANT_ADMIN', isActive: false },
      });
      await request(app.getHttpServer())
        .get(capabilityPath)
        .set('Cookie', cookies.TENANT_ADMIN)
        .expect(401);
      await prisma.user.update({ where: { id }, data: { isActive: true } });
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { status: 'SUSPENDED' },
      });
      // Existing JWT strategy rejects suspended tenant accounts before TenantGuard.
      await request(app.getHttpServer())
        .get(capabilityPath)
        .set('Cookie', cookies.TENANT_ADMIN)
        .expect(401);
    } finally {
      await prisma.user.update({
        where: { id },
        data: { role: 'TENANT_ADMIN', isActive: true },
      });
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { status: 'ACTIVE' },
      });
    }
  });

  it('exposes no direct property DELETE and preserves fixture tree', async () => {
    await request(app.getHttpServer())
      .delete(`/properties/${prefix}-archived/permanent-deletion`)
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/properties/${prefix}-archived/permanent-deletion`)
      .set('Cookie', cookies.TENANT_ADMIN)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/properties/permanent-deletion-operations/unknown/execute`)
      .set('Cookie', cookies.TENANT_ADMIN)
      .send({ confirmation: 'ELIMINAR' })
      .expect(404);
    expect(
      await prisma.property.count({
        where: {
          tenantId,
          id: { notIn: [`${prefix}-review-clear`, `${prefix}-request`] },
        },
      }),
    ).toBe(7);
    expect(await prisma.rentalContract.count({ where: { tenantId } })).toBe(4);
  });

  it('protects the controlled upload HTTP route and records a single idempotent synthetic upload', async () => {
    const path = `/property-images/upload-controlled/${prefix}-active`;
    await request(app.getHttpServer()).post(path).expect(401);
    const key = randomUUID();
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookies.other)
      .set('idempotency-key', key)
      .attach('file', Buffer.from('synthetic-http-image'), {
        filename: 'fixture.webp',
        contentType: 'image/webp',
      })
      .expect(404);
    expect(controlledStorage.putCreateOnly).not.toHaveBeenCalled();
    const upload = () =>
      request(app.getHttpServer())
        .post(path)
        .set('Cookie', cookies.TENANT_ADMIN)
        .set('idempotency-key', key)
        .attach('file', Buffer.from('synthetic-http-image'), {
          filename: 'fixture.webp',
          contentType: 'image/webp',
        });
    const first = await upload().expect(201);
    const second = await upload().expect(201);
    expect(second.body).toEqual(first.body);
    expect(controlledStorage.putCreateOnly).toHaveBeenCalledTimes(1);
    expect(controlledStorage.deleteObject).not.toHaveBeenCalled();
  });
});
