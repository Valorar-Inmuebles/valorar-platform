import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { PropertyPermanentDeletionModule } from '../src/modules/property-permanent-deletion/property-permanent-deletion.module';
import { PropertyPermanentDeletionService } from '../src/modules/property-permanent-deletion/property-permanent-deletion.service';
import { PropertyDeletionEngineService } from '../src/modules/property-permanent-deletion/engine/property-deletion-engine.service';
import { PropertyDeletionEngineRepository } from '../src/modules/property-permanent-deletion/engine/property-deletion-engine.repository';
import { PropertyStorageRepository } from '../src/modules/storage/property-storage.repository';
import { PropertyStorageService } from '../src/modules/storage/property-storage.service';
import { S3CompatibleStorageService } from '../src/modules/storage/services/s3-compatible-storage.service';
import {
  imageLocatorDigest,
  storageDigest,
} from '../src/modules/storage/property-storage.types';
import type { AuthenticatedUser } from '../src/common/types/authenticated-user.type';
import type {
  RentalContractStatus,
  UserRole,
} from '../generated/prisma/client';

describe('E2 — isolated PostgreSQL durable engine (no successful physical deletion)', () => {
  const prefix = `e2-${randomUUID()}`;
  const tenantId = `${prefix}-tenant`;
  const otherTenantId = `${prefix}-other`;
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
  });
  let module: TestingModule;
  let prisma: PrismaService;
  let engine: PropertyDeletionEngineService;
  let repository: PropertyDeletionEngineRepository;
  let authorization: PropertyPermanentDeletionService;
  let created = false;
  let counter = 0;
  let featureId: string;
  let existingContracts: { id: string; digest: string }[];
  const users: Record<string, AuthenticatedUser> = {};
  const logs: unknown[] = [];

  beforeAll(async () => {
    const identity = await pool.query(
      `SELECT current_setting('neon.project_id') AS project,current_setting('neon.branch_id') AS branch,current_setting('neon.endpoint_id') AS endpoint,current_database() AS database`,
    );
    expect(identity.rows).toEqual([
      {
        project: 'square-lab-71259415',
        branch: 'br-hidden-mud-ach3itrr',
        endpoint: 'ep-super-glade-ac3ywgv7',
        database: 'neondb',
      },
    ]);
    existingContracts = (
      await pool.query<{ id: string; digest: string }>(
        'SELECT id, md5(row_to_json(c)::text) AS digest FROM "RentalContract" c ORDER BY id',
      )
    ).rows;
    module = await Test.createTestingModule({
      imports: [PrismaModule, PropertyPermanentDeletionModule],
    }).compile();
    module.useLogger({
      log: () => {},
      error: (message: unknown) => logs.push(message),
      warn: (message: unknown) => logs.push(message),
    });
    await module.init();
    prisma = module.get(PrismaService);
    engine = module.get(PropertyDeletionEngineService);
    repository = module.get(PropertyDeletionEngineRepository);
    authorization = module.get(PropertyPermanentDeletionService);
    await prisma.$transaction(async (tx) => {
      await tx.tenant.createMany({
        data: [tenantId, otherTenantId].map((id) => ({
          id,
          name: 'E2 synthetic',
          slug: id,
        })),
      });
      for (const role of [
        'TENANT_ADMIN',
        'SUPER_ADMIN',
        'MANAGER',
        'AGENT',
        'COLLABORATOR',
      ] as UserRole[]) {
        const row = await tx.user.create({
          data: {
            id: `${prefix}-${role}`,
            tenantId: role === 'SUPER_ADMIN' ? null : tenantId,
            role,
            name: 'E2 Synthetic',
            firstName: 'E2',
            lastName: role,
            email: `${prefix}-${role}@example.invalid`,
            passwordHash: 'not-a-login-credential',
          },
        });
        users[role] = {
          id: row.id,
          tenantId: row.tenantId,
          role: row.role,
          name: row.name,
          email: row.email,
        };
      }
      const row = await tx.user.create({
        data: {
          id: `${prefix}-other-admin`,
          tenantId: otherTenantId,
          role: 'TENANT_ADMIN',
          name: 'E2 Other',
          firstName: 'E2',
          lastName: 'Other',
          email: `${prefix}-other@example.invalid`,
          passwordHash: 'not-a-login-credential',
        },
      });
      users.other = {
        id: row.id,
        tenantId: row.tenantId,
        role: row.role,
        name: row.name,
        email: row.email,
      };
    });
    created = true;
    featureId = (
      await prisma.propertyFeature.findFirstOrThrow({ select: { id: true } })
    ).id;
    await setEnabled(true);
  });

  async function setEnabled(enabled: boolean) {
    const current = await authorization.getConfiguration(
      tenantId,
      users.SUPER_ADMIN,
    );
    return authorization.configure(tenantId, users.SUPER_ADMIN, {
      enabled,
      expectedVersion: current.version,
    });
  }

  async function property(
    active = false,
    tree = false,
    verifiedSynthetic = true,
  ) {
    const id = `${prefix}-p${++counter}`;
    const root = await prisma.property.create({
      data: {
        id,
        tenantId,
        createdById: users.TENANT_ADMIN.id,
        title: 'E2 synthetic property',
        city: 'Synthetic',
        slug: id,
        propertyType: 'HOUSE',
        isActive: active,
      },
    });
    // Explicit positive evidence for this newly generated synthetic identity only.
    // No runtime issuer exists. A normal API/import INSERT remains unverified.
    if (verifiedSynthetic)
      await prisma.propertyContractHistoryEvidence.create({
        data: {
          tenantId,
          propertyId: id,
          origin: 'VERIFIED_NEW_IDENTITY',
          coverageFrom: root.contractHistoryTrackedSince,
          evidenceRef: `synthetic-fixture:${id}`,
          evidenceDigest: createHash('sha256')
            .update(
              JSON.stringify({
                prefix,
                id,
                origin: 'generated-new-synthetic-identity',
              }),
            )
            .digest('hex'),
        },
      });
    if (tree) {
      const listing = await prisma.propertyListing.create({
        data: {
          id: `${id}-listing`,
          tenantId,
          propertyId: id,
          listingType: 'SALE',
          status: 'PAUSED',
        },
      });
      await prisma.propertyPrice.create({
        data: {
          id: `${id}-price`,
          tenantId,
          listingId: listing.id,
          amount: 10,
          currency: 'USD',
        },
      });
      const image = await prisma.propertyImage.create({
        data: {
          id: `${id}-image`,
          tenantId,
          propertyId: id,
          storageKey: `${tenantId}/properties/${id}/synthetic.webp`,
        },
      });
      await prisma.propertyImageProvenance.create({
        data: {
          imageId: image.id,
          tenantId,
          propertyId: id,
          classification: 'STATIC_DEMO',
          locatorDigest: imageLocatorDigest(image.storageKey, image.url),
          sourceRef: 'e2-synthetic-fixture-v1',
          evidenceDigest: storageDigest('synthetic-static-asset'),
        },
      });
      await prisma.propertyFeatureAssignment.create({
        data: { id: `${id}-feature`, tenantId, propertyId: id, featureId },
      });
      await prisma.propertyAgentAccess.create({
        data: {
          id: `${id}-access`,
          tenantId,
          propertyId: id,
          userId: users.AGENT.id,
        },
      });
    }
    return root;
  }

  async function contract(propertyId: string, status: RentalContractStatus) {
    return prisma.rentalContract.create({
      data: {
        tenantId,
        propertyId,
        internalNumber: `ALQ-${String(++counter).padStart(6, '0')}`,
        status,
        startsOn: new Date('2026-01-01'),
        propertyAddressSnapshot: 'Synthetic E2 contract',
      },
    });
  }

  const prepare = (id: string, key = randomUUID()) =>
    engine.prepare(tenantId, id, users.TENANT_ADMIN, key);

  afterAll(async () => {
    jest.restoreAllMocks();
    try {
      if (created) {
        await setEnabled(true);
        for (const op of await prisma.propertyDeletionOperation.findMany({
          where: {
            tenantId,
            dbDeletedAt: null,
            state: { in: ['PREPARED', 'FAILED'] },
          },
        }))
          await engine.abort(tenantId, op.id, users.TENANT_ADMIN);
        await setEnabled(false);
        await prisma.user.updateMany({
          where: { id: { startsWith: prefix } },
          data: { isActive: false },
        });
        await prisma.tenant.updateMany({
          where: { id: { in: [tenantId, otherTenantId] } },
          data: { status: 'SUSPENDED' },
        });
        const after = await pool.query<{ id: string; digest: string }>(
          'SELECT id,md5(row_to_json(c)::text) AS digest FROM "RentalContract" c WHERE id=ANY($1) ORDER BY id',
          [existingContracts.map((c) => c.id)],
        );
        expect(after.rows).toEqual(existingContracts);
        expect(
          await prisma.propertyDeletionOperation.count({
            where: { tenantId, dbDeletedAt: { not: null } },
          }),
        ).toBe(0);
        expect(
          await prisma.property.count({
            where: { tenantId, pendingDeletionOperationId: { not: null } },
          }),
        ).toBe(0);
        console.info(
          `E2 fixtures preserved, locks released, tenant/users disabled: ${prefix}`,
        );
      }
    } finally {
      if (module) await module.close();
      await pool.end();
    }
  });

  it.each(['DRAFT', 'ACTIVE', 'ENDED', 'CANCELLED'] as RentalContractStatus[])(
    'blocks %s contract in service and actual FK',
    async (status) => {
      const root = await property();
      const linked = await contract(root.id, status);
      await expect(prepare(root.id)).rejects.toMatchObject({
        code: 'HAS_LINKED_CONTRACTS',
      });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await expect(
          client.query('DELETE FROM "Property" WHERE id=$1 AND "tenantId"=$2', [
            root.id,
            tenantId,
          ]),
        ).rejects.toMatchObject({
          code: '23503',
          constraint: 'RentalContract_propertyId_fkey',
        });
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
      expect(
        (
          await prisma.rentalContract.findUniqueOrThrow({
            where: { id: linked.id },
          })
        ).propertyId,
      ).toBe(root.id);
      expect(await prisma.property.count({ where: { id: root.id } })).toBe(1);
    },
  );

  it('handles concurrent contract insertion using PostgreSQL locks and RESTRICT', async () => {
    const root = await property();
    const writer = await pool.connect();
    const deleter = await pool.connect();
    try {
      await writer.query('BEGIN');
      await writer.query(
        'INSERT INTO "RentalContract" (id,"tenantId","propertyId","internalNumber","propertyAddressSnapshot","startsOn","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,now())',
        [
          randomUUID(),
          tenantId,
          root.id,
          `ALQ-${String(++counter).padStart(6, '0')}`,
          'E2 synthetic race',
          '2026-01-01',
        ],
      );
      await deleter.query('BEGIN');
      await deleter.query("SET LOCAL lock_timeout='200ms'");
      await expect(
        deleter.query('DELETE FROM "Property" WHERE id=$1', [root.id]),
      ).rejects.toMatchObject({ code: '55P03' });
      await deleter.query('ROLLBACK');
      await writer.query('COMMIT');
      await deleter.query('BEGIN');
      await expect(
        deleter.query('DELETE FROM "Property" WHERE id=$1', [root.id]),
      ).rejects.toMatchObject({ code: '23503' });
    } finally {
      await deleter.query('ROLLBACK');
      await writer.query('ROLLBACK');
      writer.release();
      deleter.release();
    }
    expect(await prisma.property.count({ where: { id: root.id } })).toBe(1);
  });

  it('retains contractual history after unlink and blocks a new preparation', async () => {
    const root = await property();
    const linked = await contract(root.id, 'ENDED');
    await prisma.rentalContract.update({
      where: { id: linked.id },
      data: { propertyId: null },
    });
    expect(
      await prisma.propertyRentalContractAssociation.count({
        where: { tenantId, propertyId: root.id, contractId: linked.id },
      }),
    ).toBe(1);
    await expect(prepare(root.id)).rejects.toMatchObject({
      code: 'HISTORICAL_CONTRACTS',
    });
    await expect(
      prisma.propertyRentalContractAssociation.delete({
        where: {
          tenantId_propertyId_contractId: {
            tenantId,
            propertyId: root.id,
            contractId: linked.id,
          },
        },
      }),
    ).rejects.toThrow('PROPERTY_CONTRACT_ASSOCIATION_IMMUTABLE');
  });

  it('rejects a new cross-tenant contractual association', async () => {
    const root = await property();
    await expect(
      prisma.rentalContract.create({
        data: {
          tenantId: otherTenantId,
          propertyId: root.id,
          internalNumber: `ALQ-${String(++counter).padStart(6, '0')}`,
          startsOn: new Date('2026-01-01'),
          propertyAddressSnapshot: 'Synthetic mismatch',
        },
      }),
    ).rejects.toThrow('RENTAL_CONTRACT_PROPERTY_TENANT_MISMATCH');
  });

  it('keeps a legacy property without recorded coverage blocked', async () => {
    const legacy = await prisma.property.findFirst({
      where: {
        contractHistoryTrackedSince: null,
        historicalRentalContracts: { none: {} },
        rentalContracts: { none: {} },
      },
      select: { id: true, tenantId: true },
    });
    expect(legacy).not.toBeNull();
    if (!legacy) throw new Error('Expected an existing legacy fixture');
    await expect(
      prisma.$transaction((tx) =>
        repository.assertContractHistoryClear(tx, legacy.tenantId, legacy.id),
      ),
    ).rejects.toMatchObject({ code: 'HISTORY_UNVERIFIED' });
  });

  it('does not certify an ordinary new row or allow changing its observation timestamp', async () => {
    const root = await property(false, false, false);
    expect(root.contractHistoryTrackedSince).not.toBeNull();
    await expect(prepare(root.id)).rejects.toMatchObject({
      code: 'HISTORY_UNVERIFIED',
    });
    await expect(
      prisma.property.update({
        where: { id: root.id },
        data: { contractHistoryTrackedSince: new Date(0) },
      }),
    ).rejects.toThrow('PROPERTY_CONTRACT_HISTORY_IMMUTABLE');
    expect(
      await prisma.propertyDeletionOperation.count({
        where: { tenantId, propertyId: root.id },
      }),
    ).toBe(0);
  });

  it.each(['IMPORTED', 'HISTORICAL_RECREATION', 'UNKNOWN'] as const)(
    'denies %s origin despite an observation timestamp',
    async (origin) => {
      const root = await property(false, false, false);
      await prisma.propertyContractHistoryEvidence.create({
        data: { tenantId, propertyId: root.id, origin },
      });
      await expect(prepare(root.id)).rejects.toMatchObject({
        code: 'HISTORY_UNVERIFIED',
      });
    },
  );

  it('rejects imported identity certification and import adoption of certified identity', async () => {
    const root = await property(false, false, false);
    const sourceData = {
      tenantId,
      entityType: 'property',
      entityId: root.id,
      sourceSystem: 'e3b1-synthetic',
      sourceId: root.id,
      migrationBatchId: prefix,
    };
    await prisma.migrationSourceRef.create({ data: sourceData });
    await expect(
      prisma.propertyContractHistoryEvidence.create({
        data: {
          tenantId,
          propertyId: root.id,
          origin: 'VERIFIED_NEW_IDENTITY',
          coverageFrom: root.contractHistoryTrackedSince,
          evidenceRef: 'synthetic-invalid-import-certificate',
          evidenceDigest: 'a'.repeat(64),
        },
      }),
    ).rejects.toThrow('PROPERTY_HISTORY_EVIDENCE_UNVERIFIED');
    await expect(prepare(root.id)).rejects.toMatchObject({
      code: 'HISTORY_UNVERIFIED',
    });
    const certified = await property();
    await expect(
      prisma.migrationSourceRef.create({
        data: { ...sourceData, sourceId: certified.id, entityId: certified.id },
      }),
    ).rejects.toThrow('PROPERTY_HISTORY_ORIGIN_CONFLICT');
  });

  it('validates evidence scope/completeness and preserves its immutability', async () => {
    const root = await property(false, false, false);
    const data = {
      tenantId,
      propertyId: root.id,
      origin: 'VERIFIED_NEW_IDENTITY' as const,
      coverageFrom: root.contractHistoryTrackedSince,
      evidenceRef: 'synthetic-coverage-proof',
      evidenceDigest: 'a'.repeat(64),
    };
    await expect(
      prisma.propertyContractHistoryEvidence.create({
        data: { ...data, tenantId: otherTenantId },
      }),
    ).rejects.toThrow('PROPERTY_HISTORY_EVIDENCE_CONTEXT');
    await expect(
      prisma.propertyContractHistoryEvidence.create({
        data: { ...data, coverageFrom: new Date(0) },
      }),
    ).rejects.toThrow('PROPERTY_HISTORY_EVIDENCE_UNVERIFIED');
    await expect(
      prisma.propertyContractHistoryEvidence.create({
        data: { ...data, evidenceDigest: null },
      }),
    ).rejects.toThrow();
    const recorded = await prisma.propertyContractHistoryEvidence.create({
      data,
    });
    await expect(
      prisma.propertyContractHistoryEvidence.update({
        where: { id: recorded.id },
        data: { origin: 'UNKNOWN' },
      }),
    ).rejects.toThrow('PROPERTY_HISTORY_EVIDENCE_IMMUTABLE');
  });

  it('serializes competing origin evidence and import source registration', async () => {
    const root = await property(false, false, false);
    const results = await Promise.allSettled([
      prisma.propertyContractHistoryEvidence.create({
        data: {
          tenantId,
          propertyId: root.id,
          origin: 'VERIFIED_NEW_IDENTITY',
          coverageFrom: root.contractHistoryTrackedSince,
          evidenceRef: 'synthetic-origin-race',
          evidenceDigest: 'b'.repeat(64),
        },
      }),
      prisma.migrationSourceRef.create({
        data: {
          tenantId,
          entityType: 'property',
          entityId: root.id,
          sourceSystem: 'e3b1-synthetic',
          sourceId: root.id,
          migrationBatchId: prefix,
        },
      }),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    const evidence = await prisma.propertyContractHistoryEvidence.count({
      where: { tenantId, propertyId: root.id },
    });
    const sources = await prisma.migrationSourceRef.count({
      where: { tenantId, entityId: root.id },
    });
    expect(evidence + sources).toBe(1);
  });

  it('blocks known historical links even when origin is unverified, including at the FK', async () => {
    const root = await property(false, false, false);
    const linked = await contract(root.id, 'DRAFT');
    await prisma.rentalContract.update({
      where: { id: linked.id },
      data: { propertyId: null },
    });
    await expect(prepare(root.id)).rejects.toMatchObject({
      code: 'HISTORICAL_CONTRACTS',
    });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await expect(
        client.query('DELETE FROM "Property" WHERE id=$1 AND "tenantId"=$2', [
          root.id,
          tenantId,
        ]),
      ).rejects.toMatchObject({
        code: '23503',
        constraint: 'PropertyRentalContractAssociation_property_fkey',
      });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
    expect(await prisma.property.count({ where: { id: root.id } })).toBe(1);
  });

  it.each(['MANAGER', 'AGENT', 'COLLABORATOR', 'SUPER_ADMIN'])(
    'denies %s without creating operations',
    async (role) => {
      const root = await property();
      await expect(
        engine.prepare(tenantId, root.id, users[role], randomUUID()),
      ).rejects.toThrow(ForbiddenException);
      expect(
        await prisma.propertyDeletionOperation.count({
          where: { tenantId, propertyId: root.id },
        }),
      ).toBe(0);
    },
  );

  it('denies foreign tenant, active property and capability revocation', async () => {
    const root = await property();
    await expect(
      engine.prepare(tenantId, root.id, users.other, randomUUID()),
    ).rejects.toThrow(ForbiddenException);
    const active = await property(true);
    await expect(prepare(active.id)).rejects.toMatchObject({
      code: 'PROPERTY_ACTIVE',
    });
    const operation = await prepare(root.id);
    await setEnabled(false);
    try {
      await expect(
        engine.execute(tenantId, operation.id, users.TENANT_ADMIN),
      ).rejects.toMatchObject({ code: 'CAPABILITY_DISABLED' });
      expect(
        (await engine.get(tenantId, operation.id, users.TENANT_ADMIN))
          .dbDeletedAt,
      ).toBeNull();
      await engine.abort(tenantId, operation.id, users.TENANT_ADMIN);
    } finally {
      await setEnabled(true);
    }
    await expect(
      engine.get(otherTenantId, operation.id, users.other),
    ).rejects.toThrow(NotFoundException);
  });

  it('prepares durable minimal manifest/resources and blocks all core writers', async () => {
    const root = await property(false, true);
    const operation = await prepare(root.id);
    const stored = await prisma.propertyDeletionOperation.findUniqueOrThrow({
      where: { id: operation.id },
    });
    expect(stored.state).toBe('PREPARED');
    expect(JSON.stringify(stored.manifest)).not.toContain(root.title);
    expect(JSON.stringify(stored.manifest)).not.toContain('Synthetic');
    const resources = await prisma.propertyDeletionResource.findMany({
      where: { tenantId, operationId: operation.id },
    });
    expect(resources).toHaveLength(1);
    expect(resources[0]).toMatchObject({
      classification: 'STATIC_DEMO',
      backendId: null,
      cleanupState: 'NOT_STARTED',
    });
    const writes = [
      () =>
        prisma.property.update({
          where: { id: root.id },
          data: { isActive: true },
        }),
      () =>
        prisma.propertyListing.update({
          where: { id: `${root.id}-listing` },
          data: { status: 'ACTIVE' },
        }),
      () =>
        prisma.propertyPrice.update({
          where: { id: `${root.id}-price` },
          data: { amount: 20 },
        }),
      () =>
        prisma.propertyImage.update({
          where: { id: `${root.id}-image` },
          data: { storageKey: 'replacement.webp' },
        }),
      () =>
        prisma.propertyFeatureAssignment.update({
          where: { id: `${root.id}-feature` },
          data: { value: 'changed' },
        }),
      () =>
        prisma.propertyAgentAccess.update({
          where: { id: `${root.id}-access` },
          data: { canEdit: true },
        }),
      () =>
        prisma.propertyImage.create({
          data: { tenantId, propertyId: root.id, storageKey: 'late.webp' },
        }),
    ];
    for (const write of writes) await expect(write()).rejects.toThrow();
    await engine.abort(tenantId, operation.id, users.TENANT_ADMIN);
    await expect(
      prisma.property.update({
        where: { id: root.id },
        data: { isActive: true },
      }),
    ).resolves.toMatchObject({ isActive: true });
    expect(
      (
        await prisma.propertyListing.findUniqueOrThrow({
          where: { id: `${root.id}-listing` },
        })
      ).status,
    ).toBe('PAUSED');
  });

  it('converges duplicate keys and rejects different keys/targets concurrently', async () => {
    const root = await property();
    const key = randomUUID();
    const results = await Promise.all([
      prepare(root.id, key),
      prepare(root.id, key),
    ]);
    expect(results[0].id).toBe(results[1].id);
    await expect(prepare(root.id)).rejects.toMatchObject({ code: 'CONFLICT' });
    const other = await property();
    await expect(prepare(other.id, key)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    expect(
      await prisma.propertyDeletionOperation.count({
        where: { tenantId, propertyId: root.id },
      }),
    ).toBe(1);
  });

  it('rolls preparation back on failure and retries the same idempotency key safely', async () => {
    const root = await property(false, true);
    const key = randomUUID();
    const spy = jest
      .spyOn(repository, 'event')
      .mockRejectedValueOnce(
        new Error('SECRET_ERROR_https://provider.invalid?token=private'),
      );
    await expect(prepare(root.id, key)).rejects.toMatchObject({
      code: 'TRANSACTION_FAILED',
    });
    spy.mockRestore();
    expect(
      await prisma.propertyDeletionOperation.count({
        where: { tenantId, propertyId: root.id },
      }),
    ).toBe(0);
    expect(
      (await prisma.property.findUniqueOrThrow({ where: { id: root.id } }))
        .pendingDeletionOperationId,
    ).toBeNull();
    const op = await prepare(root.id, key);
    expect(op.state).toBe('PREPARED');
    expect(JSON.stringify(logs)).not.toContain('SECRET_ERROR');
  });

  it('persists failures and retry state across new service instances without early DELETE', async () => {
    const root = await property(false, true);
    const op = await prepare(root.id);
    const spy = jest
      .spyOn(repository, 'commitDeletion')
      .mockRejectedValueOnce(new Error('SECRET_DATABASE_PAYLOAD'));
    await expect(
      engine.execute(tenantId, op.id, users.TENANT_ADMIN),
    ).rejects.toMatchObject({ code: 'TRANSACTION_FAILED' });
    spy.mockRestore();
    expect((await engine.get(tenantId, op.id, users.TENANT_ADMIN)).state).toBe(
      'FAILED',
    );
    await prisma.propertyDeletionOperation.update({
      where: { id: op.id },
      data: { nextAttemptAt: new Date(0) },
    });
    const restarted = new PropertyDeletionEngineService(
      repository,
      authorization,
    );
    expect(
      (await restarted.retry(tenantId, op.id, users.TENANT_ADMIN)).state,
    ).toBe('PREPARED');
    await expect(
      restarted.execute(tenantId, op.id, users.TENANT_ADMIN),
    ).rejects.toMatchObject({ code: 'E3_NOT_READY' });
    expect(
      await restarted.get(tenantId, op.id, users.TENANT_ADMIN),
    ).toMatchObject({
      state: 'PREPARED',
      dbDeletedAt: null,
      errorCode: 'E3_NOT_READY',
    });
    expect(
      await prisma.propertyImage.count({ where: { propertyId: root.id } }),
    ).toBe(1);
    expect(
      await prisma.propertyPrice.count({
        where: { listingId: `${root.id}-listing` },
      }),
    ).toBe(1);
    expect(JSON.stringify(logs)).not.toContain('SECRET_DATABASE_PAYLOAD');
  });

  it('blocks contract association after preparation and preserves the E3 gate', async () => {
    const root = await property();
    const op = await prepare(root.id);
    await expect(contract(root.id, 'ENDED')).rejects.toThrow(
      'PROPERTY_DELETION_LOCKED',
    );
    await expect(
      engine.execute(tenantId, op.id, users.TENANT_ADMIN),
    ).rejects.toMatchObject({ code: 'E3_NOT_READY' });
    const unlinked = await property();
    const other = await prepare(unlinked.id);
    await expect(
      engine.execute(tenantId, other.id, users.TENANT_ADMIN),
    ).rejects.toMatchObject({ code: 'E3_NOT_READY' });
  });

  it('recovers expired preparations under revocation without deletion', async () => {
    const root = await property();
    const op = await prepare(root.id);
    await prisma.propertyDeletionOperation.update({
      where: { id: op.id },
      data: { expiresAt: new Date(0) },
    });
    await setEnabled(false);
    try {
      expect((await engine.recoverExpired(tenantId)).recovered).toBe(1);
      expect(
        await engine.get(tenantId, op.id, users.TENANT_ADMIN),
      ).toMatchObject({
        state: 'ABORTED',
        dbDeletedAt: null,
        errorCode: 'EXPIRED',
      });
      expect(
        (await prisma.property.findUniqueOrThrow({ where: { id: root.id } }))
          .pendingDeletionOperationId,
      ).toBeNull();
    } finally {
      await setEnabled(true);
    }
  });

  it('serializes preparation against concurrent child writes and capability changes', async () => {
    const root = await property(false, true);
    const writer = await pool.connect();
    let release!: () => void;
    let entered!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ready = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const realRepository = new PropertyDeletionEngineRepository(prisma);
    const spy = jest
      .spyOn(repository, 'captureManifest')
      .mockImplementationOnce(async (...args) => {
        entered();
        await held;
        return realRepository.captureManifest(...args);
      });
    const pending = prepare(root.id);
    try {
      await ready;
      await writer.query('BEGIN');
      await writer.query("SET LOCAL lock_timeout='200ms'");
      await expect(
        writer.query('UPDATE "PropertyImage" SET "storageKey"=$1 WHERE id=$2', [
          'racing.webp',
          `${root.id}-image`,
        ]),
      ).rejects.toMatchObject({ code: '55P03' });
      await writer.query('ROLLBACK');
      await writer.query('BEGIN');
      await writer.query("SET LOCAL lock_timeout='200ms'");
      await expect(
        writer.query('SELECT id FROM "Tenant" WHERE id=$1 FOR UPDATE', [
          tenantId,
        ]),
      ).rejects.toMatchObject({ code: '55P03' });
    } finally {
      await writer.query('ROLLBACK');
      writer.release();
      release();
      spy.mockRestore();
    }
    const op = await pending;
    expect(op.state).toBe('PREPARED');
    expect(
      (
        await prisma.propertyImage.findUniqueOrThrow({
          where: { id: `${root.id}-image` },
        })
      ).storageKey,
    ).toContain('synthetic.webp');
  });

  it('fences duplicate execution attempts without advancing the DB phase', async () => {
    const root = await property(false, true);
    const op = await prepare(root.id);
    const results = await Promise.allSettled([
      engine.execute(tenantId, op.id, users.TENANT_ADMIN),
      engine.execute(tenantId, op.id, users.TENANT_ADMIN),
    ]);
    for (const result of results)
      expect(result).toMatchObject({
        status: 'rejected',
        reason: { code: 'E3_NOT_READY' },
      });
    expect(await engine.get(tenantId, op.id, users.TENANT_ADMIN)).toMatchObject(
      { state: 'PREPARED', dbDeletedAt: null, storageState: 'NOT_STARTED' },
    );
    expect(await prisma.property.count({ where: { id: root.id } })).toBe(1);
    expect(
      await prisma.propertyDeletionEvent.count({
        where: { operationId: op.id, type: 'DB_DELETED' },
      }),
    ).toBe(0);
  });

  it('revalidates role, user activity and tenant activity from persistence', async () => {
    const root = await property();
    const op = await prepare(root.id);
    try {
      await prisma.user.update({
        where: { id: users.TENANT_ADMIN.id },
        data: { role: 'MANAGER' },
      });
      await expect(
        engine.execute(tenantId, op.id, users.TENANT_ADMIN),
      ).rejects.toThrow(ForbiddenException);
      await prisma.user.update({
        where: { id: users.TENANT_ADMIN.id },
        data: { role: 'TENANT_ADMIN', isActive: false },
      });
      await expect(
        engine.execute(tenantId, op.id, users.TENANT_ADMIN),
      ).rejects.toThrow(ForbiddenException);
      await prisma.user.update({
        where: { id: users.TENANT_ADMIN.id },
        data: { isActive: true },
      });
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { status: 'SUSPENDED' },
      });
      await expect(
        engine.execute(tenantId, op.id, users.TENANT_ADMIN),
      ).rejects.toThrow(ForbiddenException);
    } finally {
      await prisma.user.update({
        where: { id: users.TENANT_ADMIN.id },
        data: { role: 'TENANT_ADMIN', isActive: true },
      });
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { status: 'ACTIVE' },
      });
    }
    expect(
      (await engine.get(tenantId, op.id, users.TENANT_ADMIN)).dbDeletedAt,
    ).toBeNull();
  });

  it('rejects a changed durable manifest and expires retry preparations safely', async () => {
    const root = await property();
    const op = await prepare(root.id);
    const stored = await prisma.propertyDeletionOperation.findUniqueOrThrow({
      where: { id: op.id },
    });
    await prisma.propertyDeletionOperation.update({
      where: { id: op.id },
      data: { manifestHash: 'invalid-synthetic-hash' },
    });
    await expect(
      engine.execute(tenantId, op.id, users.TENANT_ADMIN),
    ).rejects.toMatchObject({ code: 'INVALID_MANIFEST' });
    await prisma.propertyDeletionOperation.update({
      where: { id: op.id },
      data: { manifestHash: stored.manifestHash, expiresAt: new Date(0) },
    });
    const replacement = await prepare(root.id);
    expect(replacement.id).not.toBe(op.id);
    expect(await engine.get(tenantId, op.id, users.TENANT_ADMIN)).toMatchObject(
      { state: 'ABORTED', errorCode: 'EXPIRED' },
    );
    expect(
      (await prisma.property.findUniqueOrThrow({ where: { id: root.id } }))
        .pendingDeletionOperationId,
    ).toBe(replacement.id);
  });

  it('refuses secret-like storage keys without persisting a manifest', async () => {
    const root = await property();
    await prisma.propertyImage.create({
      data: {
        tenantId,
        propertyId: root.id,
        storageKey: 'https://example.invalid?secret=synthetic',
      },
    });
    await expect(prepare(root.id)).rejects.toMatchObject({
      code: 'INVALID_MANIFEST',
    });
    expect(
      await prisma.propertyDeletionOperation.count({
        where: { propertyId: root.id, tenantId },
      }),
    ).toBe(0);
  });

  function storageFixture() {
    const adapter = {
      describeBackend: () => ({
        backendId: 'e3b2-simulated-backend',
        namespace: 'independent-simulated-bucket',
      }),
      getPublicUrl: (key: string) => `https://storage.invalid/${key}`,
      getSignedUploadUrl: jest.fn((key: string) =>
        Promise.resolve({
          storageKey: key,
          publicUrl: `https://storage.invalid/${key}`,
          uploadUrl: 'https://signed.invalid/simulated',
        }),
      ),
      putCreateOnly: jest.fn((key: string, bytes: Buffer) =>
        Promise.resolve({
          backendId: 'e3b2-simulated-backend',
          namespace: 'independent-simulated-bucket',
          storageKey: key,
          contentDigest: storageDigest(bytes),
          generation: `simulated:${key}`,
          receiptDigest: storageDigest(`receipt:${key}`),
          createOnly: true as const,
        }),
      ),
      deleteObject: jest.fn(() => {
        throw new Error('NO PHYSICAL DELETION');
      }),
    };
    const storageRepository = new PropertyStorageRepository(prisma);
    const service = new PropertyStorageService(
      storageRepository,
      adapter as unknown as S3CompatibleStorageService,
    );
    return { adapter, service, storageRepository };
  }

  async function archive(id: string) {
    await prisma.property.update({ where: { id }, data: { isActive: false } });
  }

  it('captures a trusted upload once, replays idempotently, and reaches only the E3 barrier', async () => {
    const root = await property(true);
    const { adapter, service } = storageFixture();
    const key = randomUUID();
    const image = await service.upload(
      tenantId,
      root.id,
      key,
      'image/webp',
      Buffer.from('synthetic-image'),
    );
    const replay = await service.upload(
      tenantId,
      root.id,
      key,
      'image/webp',
      Buffer.from('synthetic-image'),
    );
    expect(replay.id).toBe(image.id);
    await expect(
      service.upload(
        tenantId,
        root.id,
        key,
        'image/webp',
        Buffer.from('different'),
      ),
    ).rejects.toThrow();
    expect(adapter.putCreateOnly).toHaveBeenCalledTimes(1);
    await archive(root.id);
    const op = await prepare(root.id);
    const resource = await prisma.propertyDeletionResource.findFirstOrThrow({
      where: { operationId: op.id },
    });
    expect(resource).toMatchObject({
      classification: 'OWNED_EXCLUSIVE',
      allowedAction: 'DELETE_AFTER_DB_COMMIT',
      imageIds: [image.id],
      cleanupState: 'NOT_STARTED',
    });
    await expect(
      engine.execute(tenantId, op.id, users.TENANT_ADMIN),
    ).rejects.toMatchObject({ code: 'E3_NOT_READY' });
    expect(adapter.deleteObject).not.toHaveBeenCalled();
  });

  it('prevents cross-tenant adoption, new shared references, alias consumers and ownership changes', async () => {
    const root = await property(true);
    const { service } = storageFixture();
    const image = await service.upload(
      tenantId,
      root.id,
      randomUUID(),
      'image/webp',
      Buffer.from('synthetic-image'),
    );
    await expect(
      prisma.propertyImage.create({
        data: {
          tenantId,
          propertyId: root.id,
          storageKey: image.storageKey,
          url: image.url,
        },
      }),
    ).rejects.toThrow('PROPERTY_STORAGE_EXCLUSIVE');
    const another = await property(true);
    await expect(
      prisma.propertyImage.create({
        data: {
          tenantId,
          propertyId: another.id,
          storageKey: image.storageKey,
          url: image.url,
        },
      }),
    ).rejects.toThrow('PROPERTY_STORAGE_CONTEXT');
    await expect(
      prisma.propertyImage.create({
        data: {
          tenantId: otherTenantId,
          propertyId: root.id,
          storageKey: image.storageKey,
          url: image.url,
        },
      }),
    ).rejects.toThrow('PROPERTY_TENANT_MISMATCH');
    await expect(
      prisma.propertyImage.update({
        where: { id: image.id },
        data: { url: 'https://external.invalid/changed' },
      }),
    ).rejects.toThrow('PROPERTY_STORAGE_IDENTITY_IMMUTABLE');
    await expect(
      prisma.storageUploadIntent.update({
        where: { id: image.id },
        data: { exclusive: false },
      }),
    ).rejects.toThrow('PROPERTY_STORAGE_EVIDENCE_IMMUTABLE');
    await expect(
      prisma.user.update({
        where: { id: users.AGENT.id },
        data: { avatarUrl: image.url!.replace('owned-v1/', '%6fwned-v1%2f') },
      }),
    ).rejects.toThrow('PROPERTY_STORAGE_EXCLUSIVE');
    await expect(
      service.upload(
        otherTenantId,
        root.id,
        randomUUID(),
        'image/webp',
        Buffer.from('foreign'),
      ),
    ).rejects.toThrow();
  });

  it('retains an explicitly shared acquired object and deduplicates its references', async () => {
    const root = await property(true);
    const { adapter, storageRepository } = storageFixture();
    // Synthetic trusted acquisition declares sharing BEFORE any exclusivity certificate.
    const id = randomUUID();
    const key = `owned-v1/${id}.webp`;
    await storageRepository.issue({
      id,
      tenantId,
      propertyId: root.id,
      ...adapter.describeBackend(),
      storageKey: key,
      publicUrl: adapter.getPublicUrl(key),
      origin: 'CONTROLLED_UPLOAD',
      exclusive: false,
      mimeType: 'image/webp',
      requestKeyHash: storageDigest(id),
      requestHash: storageDigest(id),
      contentDigest: storageDigest('shared'),
    });
    await storageRepository.claim(tenantId, root.id, id);
    const receipt = await adapter.putCreateOnly(key, Buffer.from('shared'));
    const image = await storageRepository.settle(tenantId, root.id, id, {
      receiptDigest: receipt.receiptDigest,
      generation: receipt.generation,
    });
    const duplicate = await prisma.propertyImage.create({
      data: { tenantId, propertyId: root.id, storageKey: key, url: image.url },
    });
    await archive(root.id);
    const op = await prepare(root.id);
    const resources = await prisma.propertyDeletionResource.findMany({
      where: { operationId: op.id },
    });
    expect(resources).toHaveLength(1);
    expect(resources[0]).toMatchObject({
      classification: 'SHARED_RETAINED',
      allowedAction: 'RETAIN',
      imageIds: [image.id, duplicate.id].sort(),
    });
    expect(adapter.deleteObject).not.toHaveBeenCalled();
  });

  it.each(['STATIC_DEMO', 'EXTERNAL_REFERENCE'])(
    'retains trusted %s references and produces a deterministic V2',
    async (classification) => {
      const root = await property();
      const images: string[] = [];
      for (let i = 0; i < 2; i++) {
        const image = await prisma.propertyImage.create({
          data: {
            tenantId,
            propertyId: root.id,
            storageKey: `fixture/${classification}`,
            url: 'https://reference.invalid/fixture.webp',
          },
        });
        images.push(image.id);
        await prisma.propertyImageProvenance.create({
          data: {
            imageId: image.id,
            tenantId,
            propertyId: root.id,
            classification,
            locatorDigest: imageLocatorDigest(image.storageKey, image.url),
            sourceRef: 'synthetic-trusted-source',
            evidenceDigest: storageDigest('same-source'),
          },
        });
      }
      const first = await repository.withLocks(
        tenantId,
        users.TENANT_ADMIN.id,
        root.id,
        (tx) => repository.captureManifest(tx, tenantId, root.id),
      );
      const second = await repository.withLocks(
        tenantId,
        users.TENANT_ADMIN.id,
        root.id,
        (tx) => repository.captureManifest(tx, tenantId, root.id),
      );
      expect(first.manifestHash).toBe(second.manifestHash);
      expect(first.manifest.schemaVersion).toBe(2);
      expect(first.manifest.resources).toHaveLength(1);
      expect(first.manifest.resources[0]).toMatchObject({
        classification,
        allowedAction: 'RETAIN',
        imageIds: images.sort(),
      });
      expect(JSON.stringify(first.manifest)).not.toContain('https://');
      await prepare(root.id);
    },
  );

  it('blocks a manually supplied external URL, legacy key and signed PUT even after metadata is attached', async () => {
    for (const storageKey of ['legacy/object.webp', 'manual/external.webp']) {
      const root = await property();
      await prisma.propertyImage.create({
        data: {
          tenantId,
          propertyId: root.id,
          storageKey,
          url: 'https://external.invalid/photo.webp',
        },
      });
      await expect(prepare(root.id)).rejects.toMatchObject({
        code: 'OWNERSHIP_UNVERIFIED',
      });
    }
    const root = await property(true);
    const { service, adapter } = storageFixture();
    const signed = await service.issueSigned(tenantId, root.id, 'image/webp');
    await prisma.propertyImage.create({
      data: {
        tenantId,
        propertyId: root.id,
        storageKey: signed.storageKey,
        url: signed.publicUrl,
      },
    });
    await archive(root.id);
    await expect(prepare(root.id)).rejects.toMatchObject({
      code: 'OWNERSHIP_UNVERIFIED',
    });
    expect(adapter.deleteObject).not.toHaveBeenCalled();
  });

  it('blocks in-flight uploads and concurrent replay without repeating the PUT', async () => {
    const root = await property(true);
    const { adapter, service } = storageFixture();
    const realPut = adapter.putCreateOnly.getMockImplementation()!;
    let release!: () => void;
    let entered!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ready = new Promise<void>((resolve) => {
      entered = resolve;
    });
    adapter.putCreateOnly.mockImplementationOnce(async (...args) => {
      entered();
      await held;
      return realPut(...args);
    });
    const key = randomUUID();
    const uploading = service.upload(
      tenantId,
      root.id,
      key,
      'image/webp',
      Buffer.from('in-flight'),
    );
    try {
      await ready;
      await expect(
        service.upload(
          tenantId,
          root.id,
          key,
          'image/webp',
          Buffer.from('in-flight'),
        ),
      ).rejects.toThrow();
      await archive(root.id);
      await expect(prepare(root.id)).rejects.toMatchObject({
        code: 'OWNERSHIP_UNVERIFIED',
      });
      await prisma.property.update({
        where: { id: root.id },
        data: { isActive: true },
      });
    } finally {
      release();
    }
    await uploading;
    expect(adapter.putCreateOnly).toHaveBeenCalledTimes(1);
    await archive(root.id);
    await prepare(root.id);
    expect(adapter.deleteObject).not.toHaveBeenCalled();
  });

  it('keeps an ambiguous upload blocked and never certifies by retry or elapsed time', async () => {
    const root = await property(true);
    const { adapter, service } = storageFixture();
    adapter.putCreateOnly.mockRejectedValueOnce(
      new Error('simulated ambiguous timeout'),
    );
    const key = randomUUID();
    await expect(
      service.upload(
        tenantId,
        root.id,
        key,
        'image/webp',
        Buffer.from('uncertain'),
      ),
    ).rejects.toThrow('timeout');
    await expect(
      service.upload(
        tenantId,
        root.id,
        key,
        'image/webp',
        Buffer.from('uncertain'),
      ),
    ).rejects.toThrow();
    await archive(root.id);
    await expect(prepare(root.id)).rejects.toMatchObject({
      code: 'OWNERSHIP_UNVERIFIED',
    });
    expect(adapter.putCreateOnly).toHaveBeenCalledTimes(1);
    expect(adapter.deleteObject).not.toHaveBeenCalled();
  });

  it('includes acquired orphan objects and prevents duplicate exclusive references under repeatable read', async () => {
    const root = await property(true);
    const { adapter, storageRepository } = storageFixture();
    const id = randomUUID();
    const key = `owned-v1/${id}.webp`;
    await storageRepository.issue({
      id,
      tenantId,
      propertyId: root.id,
      ...adapter.describeBackend(),
      storageKey: key,
      publicUrl: adapter.getPublicUrl(key),
      origin: 'CONTROLLED_UPLOAD',
      mimeType: 'image/webp',
      requestKeyHash: storageDigest(id),
      requestHash: storageDigest(id),
      contentDigest: storageDigest('orphan'),
    });
    await storageRepository.claim(tenantId, root.id, id);
    const receipt = await adapter.putCreateOnly(key, Buffer.from('orphan'));
    // Synthetic persisted receipt with no image metadata, representing an acquired orphan.
    await prisma.storageUploadIntent.update({
      where: { id },
      data: {
        state: 'SETTLED',
        receiptDigest: receipt.receiptDigest,
        generation: receipt.generation,
        settledAt: new Date(),
      },
    });
    const captured = await repository.withLocks(
      tenantId,
      users.TENANT_ADMIN.id,
      root.id,
      (tx) => repository.captureManifest(tx, tenantId, root.id),
    );
    expect(captured.manifest.resources[0]).toMatchObject({
      classification: 'OWNED_EXCLUSIVE',
      imageIds: [],
    });
    const stale = await pool.connect();
    try {
      await stale.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      await stale.query(
        'SELECT id FROM "PropertyImage" WHERE "propertyId"=$1',
        [root.id],
      );
      await prisma.propertyImage.create({
        data: {
          id,
          tenantId,
          propertyId: root.id,
          storageKey: key,
          url: adapter.getPublicUrl(key),
        },
      });
      await expect(
        stale.query(
          'INSERT INTO "PropertyImage" (id,"tenantId","propertyId","storageKey",url,"updatedAt") VALUES ($1,$2,$3,$4,$5,NOW())',
          [randomUUID(), tenantId, root.id, key, adapter.getPublicUrl(key)],
        ),
      ).rejects.toMatchObject({
        code: 'P0001',
        message: 'PROPERTY_STORAGE_EXCLUSIVE',
      });
    } finally {
      await stale.query('ROLLBACK');
      stale.release();
    }
    expect(
      await prisma.propertyImage.count({
        where: { tenantId, propertyId: root.id },
      }),
    ).toBe(1);
    expect(adapter.deleteObject).not.toHaveBeenCalled();
  });

  it('rejects new upload intents after preparation and preserves unknown evidence on mutation', async () => {
    const root = await property(false, true);
    await prisma.propertyImage.update({
      where: { id: `${root.id}-image` },
      data: { url: 'https://changed.invalid/fixture' },
    });
    await expect(prepare(root.id)).rejects.toMatchObject({
      code: 'OWNERSHIP_UNVERIFIED',
    });
    const clear = await property();
    await prepare(clear.id);
    const { storageRepository, adapter } = storageFixture();
    const id = randomUUID();
    await expect(
      prisma.storageUploadIntent.create({
        data: {
          id,
          tenantId,
          propertyId: clear.id,
          ...adapter.describeBackend(),
          storageKey: `owned-v1/${id}.webp`,
          publicUrl: adapter.getPublicUrl(`owned-v1/${id}.webp`),
          origin: 'CONTROLLED_UPLOAD',
          mimeType: 'image/webp',
          requestKeyHash: storageDigest(id),
          requestHash: storageDigest(id),
        },
      }),
    ).rejects.toThrow('PROPERTY_DELETION_LOCKED');
    await expect(
      storageRepository.claim(tenantId, clear.id, id),
    ).rejects.toThrow();
  });
});
