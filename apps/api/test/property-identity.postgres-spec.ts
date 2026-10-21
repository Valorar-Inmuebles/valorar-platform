import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Pool, PoolClient } from 'pg';
import { PrismaService } from '../src/prisma/prisma.service';
import { PropertyRepository } from '../src/modules/property/repositories/property.repository';
import { PropertyDeletionEngineRepository } from '../src/modules/property-permanent-deletion/engine/property-deletion-engine.repository';
import { syntheticWebProof } from './property-web-fixtures';

describe('E3B.3 identity reservations — isolated PostgreSQL, no physical deletions', () => {
  const prefix = `e3b3-${randomUUID()}`;
  const tenant = `${prefix}-t`;
  const other = `${prefix}-other`;
  const user = `${prefix}-u`;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaService();
  let client: PoolClient;
  let baseline: { id: string }[];
  let created = false;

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
      await pool.query<{ id: string }>('SELECT id FROM "Property" ORDER BY id')
    ).rows;
    await prisma.tenant.createMany({
      data: [tenant, other].map((id) => ({
        id,
        name: 'E3B.3 synthetic',
        slug: id,
      })),
    });
    await prisma.user.create({
      data: {
        id: user,
        tenantId: tenant,
        role: 'TENANT_ADMIN',
        name: 'Synthetic',
        firstName: 'Synthetic',
        lastName: 'E3B3',
        email: `${prefix}@example.invalid`,
        passwordHash: 'not-a-login-credential',
        isActive: false,
      },
    });
    created = true;
    await prisma.propertyWebSite.create({
      data: {
        id: `${prefix}-site`,
        tenantId: tenant,
        origins: ['https://synthetic.invalid'],
        deploymentId: 'e3b3-fixture',
        credentialRef: 'SYNTHETIC_WEB_SECRET',
      },
    });
  });
  beforeEach(async () => {
    client = await pool.connect();
    await client.query('BEGIN');
  });
  afterEach(async () => {
    await client.query('ROLLBACK');
    client.release();
  });
  afterAll(async () => {
    try {
      if (created)
        await prisma.tenant.updateMany({
          where: { id: { in: [tenant, other] } },
          data: { status: 'SUSPENDED' },
        });
      const current = new Set(
        (
          await pool.query<{ id: string }>('SELECT id FROM "Property"')
        ).rows.map((row) => row.id),
      );
      expect(baseline.every((row) => current.has(row.id))).toBe(true);
      expect(
        await prisma.propertyDeletionOperation.count({
          where: { tenantId: tenant },
        }),
      ).toBe(0);
    } finally {
      await prisma.onModuleDestroy();
      await pool.end();
    }
  });

  const root = (
    id: string,
    slug = id,
    t = tenant,
    code: string | null = null,
    c = client,
  ) =>
    c.query(
      `INSERT INTO "Property" (id,"tenantId","createdById",title,city,slug,"propertyType","isActive","internalCode","updatedAt") VALUES ($1,$2,$3,'Synthetic','Synthetic',$4,'HOUSE',false,$5,now())`,
      [id, t, user, slug, code],
    );
  const source = (id: string, system: string, value: string, c = client) =>
    c.query(
      `INSERT INTO "MigrationSourceRef" (id,"tenantId","entityType","entityId","sourceSystem","sourceId","migrationBatchId","updatedAt") VALUES ($1,$2,'property',$3,$4,$5,$6,now())`,
      [randomUUID(), tenant, id, system, value, randomUUID()],
    );
  async function tombstone(
    kind: string,
    value: string,
    namespace = '',
    code: string | null = null,
  ) {
    const id = kind === 'PROPERTY_ID' ? value : randomUUID();
    const operation = randomUUID();
    await client.query(
      `INSERT INTO "PropertyDeletionOperation" (id,"tenantId","propertyId","actorUserId","idempotencyKeyHash","requestHash",state,manifest,"manifestHash","updatedAt","expiresAt","dbDeletedAt","historicalInternalCode") VALUES ($1,$2,$3,$4,$1,$1,'DB_DELETED','{}',$1,now(),now(),now(),$5)`,
      [operation, tenant, id, user, code],
    );
    await client.query(
      `INSERT INTO "PropertyIdentityReservation" (id,"tenantId",kind,namespace,"identityValue","identityDigest","logicalPropertyId",state,"operationId","retiredAt") VALUES ($1,$2,$3,$4,$5,property_identity_digest($3,$4,$5),$6,'RETIRED',$7,now())`,
      [randomUUID(), tenant, kind, namespace, value, id, operation],
    );
    await client.query('SET CONSTRAINTS ALL IMMEDIATE');
    return { id, operation };
  }
  async function denied(work: () => Promise<unknown>, message: string) {
    await client.query('SAVEPOINT rejected');
    await expect(work()).rejects.toThrow(message);
    await client.query('ROLLBACK TO SAVEPOINT rejected');
  }

  it('rejects retired slug even with a new ID and changed internalCode', async () => {
    await tombstone('SLUG', 'retired-slug');
    await denied(
      () => root(randomUUID(), 'retired-slug', tenant, 'DIFFERENT'),
      'PROPERTY_IDENTITY_RESERVED_SLUG',
    );
  });
  it('never reuses a Property ID, including across tenants', async () => {
    const id = randomUUID();
    await tombstone('PROPERTY_ID', id);
    await denied(
      () => root(id, 'new-slug'),
      'PROPERTY_IDENTITY_RESERVED_PROPERTY_ID',
    );
    await denied(
      () => root(id, 'other-slug', other),
      'PropertyIdentityReservation_global_id_key',
    );
  });
  it.each(['wordpress-houzez', 'external-known-source'])(
    'rejects retired %s source with a different batch, root and code',
    async (system) => {
      await tombstone('SOURCE', '42', system);
      const id = randomUUID();
      await root(id, id, tenant, 'CHANGED');
      await denied(
        () => source(id, system, '42'),
        'PROPERTY_IDENTITY_RESERVED_SOURCE',
      );
    },
  );
  it('allows equal slug and source in another tenant and unrelated legitimate creates', async () => {
    await tombstone('SLUG', 'same-slug');
    await tombstone('SOURCE', '42', 'wordpress-houzez');
    const id = randomUUID();
    await root(id, 'same-slug', other);
    await client.query(
      `INSERT INTO "MigrationSourceRef" (id,"tenantId","entityType","entityId","sourceSystem","sourceId","migrationBatchId","updatedAt") VALUES ($1,$2,'property',$3,'wordpress-houzez','42','other-batch',now())`,
      [randomUUID(), other, id],
    );
    await root(randomUUID(), 'legitimate');
  });
  it('keeps aliases of a living root without retiring on archive/restore, and permits its own alias', async () => {
    const id = randomUUID();
    await root(id, 'before');
    await client.query(
      'UPDATE "Property" SET slug=$1,"isActive"=true WHERE id=$2',
      ['after', id],
    );
    await client.query(
      'UPDATE "Property" SET slug=$1,"isActive"=false WHERE id=$2',
      ['before', id],
    );
    expect(
      (
        await client.query(
          `SELECT state FROM "PropertyIdentityReservation" WHERE "logicalPropertyId"=$1`,
          [id],
        )
      ).rows,
    ).toEqual([{ state: 'ACTIVE' }, { state: 'ACTIVE' }, { state: 'ACTIVE' }]);
    expect(
      (
        await client.query<{ n: number }>(
          'SELECT count(*)::int n FROM "PropertyDeletionOperation" WHERE "propertyId"=$1',
          [id],
        )
      ).rows[0].n,
    ).toBe(0);
    await denied(
      () => root(randomUUID(), 'after'),
      'PROPERTY_IDENTITY_RESERVED_SLUG',
    );
  });
  it('keeps origin immutable and fences adoption while E2 has marked the root', async () => {
    const id = randomUUID();
    await root(id);
    await source(id, 'external', '1');
    await denied(
      () =>
        client.query(
          `UPDATE "MigrationSourceRef" SET "sourceId"='2' WHERE "entityId"=$1`,
          [id],
        ),
      'PROPERTY_SOURCE_IMMUTABLE',
    );
    await denied(
      () =>
        client.query(`DELETE FROM "MigrationSourceRef" WHERE "entityId"=$1`, [
          id,
        ]),
      'PROPERTY_SOURCE_IMMUTABLE',
    );
    const operation = randomUUID();
    await client.query(
      `INSERT INTO "PropertyDeletionOperation" (id,"tenantId","propertyId","actorUserId","idempotencyKeyHash","requestHash",manifest,"manifestHash","updatedAt","expiresAt") VALUES ($1,$2,$3,$4,$1,$1,'{}',$1,now(),now())`,
      [operation, tenant, id, user],
    );
    await client.query(
      'UPDATE "Property" SET "pendingDeletionOperationId"=$1 WHERE id=$2',
      [operation, id],
    );
    await denied(() => source(id, 'external', '3'), 'PROPERTY_DELETION_LOCKED');
  });
  it('rejects cross-tenant source adoption and Property identity mutation', async () => {
    const id = randomUUID();
    await root(id, id, other);
    await denied(() => source(id, 'external', '1'), 'PROPERTY_SOURCE_CONTEXT');
    await denied(
      () =>
        client.query('UPDATE "Property" SET "tenantId"=$1 WHERE id=$2', [
          tenant,
          id,
        ]),
      'PROPERTY_IDENTITY_IMMUTABLE',
    );
    await denied(
      () =>
        client.query('UPDATE "Property" SET id=$1 WHERE id=$2', [
          randomUUID(),
          id,
        ]),
      'PROPERTY_IDENTITY_IMMUTABLE',
    );
  });
  it('fences import claims, prevents retries and consumes only the matching token', async () => {
    const id = randomUUID();
    const token = randomUUID();
    for (const [kind, ns, value] of [
      ['PROPERTY_ID', '', id],
      ['SLUG', '', 'claimed'],
      ['SOURCE', 'wordpress-houzez', '42'],
    ])
      await client.query(
        'SELECT property_identity_acquire($1,$2,$3,$4,$5,$6)',
        [tenant, id, kind, ns, value, token],
      );
    await denied(() => root(id, 'claimed'), 'PROPERTY_IDENTITY_CLAIM_REQUIRED');
    await denied(
      () =>
        client.query('SELECT property_identity_acquire($1,$2,$3,$4,$5,$6)', [
          tenant,
          id,
          'SOURCE',
          'wordpress-houzez',
          '42',
          token,
        ]),
      'PROPERTY_IDENTITY_RESERVED_SOURCE',
    );
    await client.query("SELECT set_config('valorar.identity_claim',$1,true)", [
      token,
    ]);
    await root(id, 'claimed');
    await source(id, 'wordpress-houzez', '42');
    expect(
      (
        await client.query<{ n: number }>(
          `SELECT count(*)::int n FROM "PropertyIdentityReservation" WHERE "logicalPropertyId"=$1 AND state='ACTIVE'`,
          [id],
        )
      ).rows[0].n,
    ).toBe(3);
  });
  it('never takes over an expired or ambiguous claim', async () => {
    const id = randomUUID();
    const token = randomUUID();
    await client.query(
      `INSERT INTO "PropertyIdentityReservation" (id,"tenantId",kind,namespace,"identityValue","identityDigest","logicalPropertyId",state,"claimToken","claimExpiresAt") VALUES ($1,$2,'PROPERTY_ID','',$1,property_identity_digest('PROPERTY_ID','',$1),$1,'CLAIMED',$3,now()-interval '1 minute')`,
      [id, tenant, token],
    );
    await client.query("SELECT set_config('valorar.identity_claim',$1,true)", [
      token,
    ]);
    await denied(() => root(id), 'PROPERTY_IDENTITY_CLAIM_REQUIRED');
  });
  it('releases internalCode only at COMPLETED while retaining the audited value', async () => {
    const { operation } = await tombstone('SLUG', 'old-code-slug', '', 'REUSE');
    await syntheticWebProof(client, tenant, operation, `${prefix}-site`);
    await denied(
      () => root(randomUUID(), 'fresh-code-slug', tenant, 'REUSE'),
      'PROPERTY_IDENTITY_INTERNAL_CODE_PENDING',
    );
    await client.query(
      `UPDATE "PropertyDeletionOperation" SET state='COMPLETED',"completedAt"=now(),"storageState"='SUCCEEDED',"webState"='SUCCEEDED' WHERE id=$1`,
      [operation],
    );
    await root(randomUUID(), 'fresh-code-slug', tenant, 'REUSE');
    expect(
      (
        await client.query<{ historicalInternalCode: string }>(
          'SELECT "historicalInternalCode" FROM "PropertyDeletionOperation" WHERE id=$1',
          [operation],
        )
      ).rows[0].historicalInternalCode,
    ).toBe('REUSE');
    await denied(
      () => root(randomUUID(), 'old-code-slug'),
      'PROPERTY_IDENTITY_RESERVED_SLUG',
    );
  });
  it('retirement is idempotent but cannot commit without the future DELETE; rollback preserves root and refs', async () => {
    const id = randomUUID();
    await root(id);
    await source(id, 'external', '123');
    const operation = randomUUID();
    await client.query(
      `INSERT INTO "PropertyDeletionOperation" (id,"tenantId","propertyId","actorUserId","idempotencyKeyHash","requestHash",manifest,"manifestHash","updatedAt","expiresAt") VALUES ($1,$2,$3,$4,$1,$1,'{}',$1,now(),now())`,
      [operation, tenant, id, user],
    );
    await client.query(
      'UPDATE "Property" SET "pendingDeletionOperationId"=$1 WHERE id=$2',
      [operation, id],
    );
    await client.query(
      `UPDATE "PropertyDeletionOperation" SET state='DB_DELETED',"dbDeletedAt"=now() WHERE id=$1`,
      [operation],
    );
    await client.query('SAVEPOINT retirement');
    await client.query('SELECT property_identity_retire($1,$2,$3)', [
      tenant,
      id,
      operation,
    ]);
    await client.query('SELECT property_identity_retire($1,$2,$3)', [
      tenant,
      id,
      operation,
    ]);
    expect(
      (
        await client.query<{ propertyDeletionOperationId: string }>(
          'SELECT "propertyDeletionOperationId" FROM "MigrationSourceRef" WHERE "entityId"=$1',
          [id],
        )
      ).rows[0].propertyDeletionOperationId,
    ).toBe(operation);
    await expect(client.query('SET CONSTRAINTS ALL IMMEDIATE')).rejects.toThrow(
      'PROPERTY_IDENTITY_RETIREMENT_REQUIRES_DELETE_COMMIT',
    );
    await client.query('ROLLBACK TO SAVEPOINT retirement');
    expect(
      (
        await client.query<{ n: number }>(
          `SELECT count(*)::int n FROM "PropertyIdentityReservation" WHERE "logicalPropertyId"=$1 AND state='ACTIVE'`,
          [id],
        )
      ).rows[0].n,
    ).toBe(3);
    expect(
      (await client.query('SELECT id FROM "Property" WHERE id=$1', [id]))
        .rowCount,
    ).toBe(1);
  });
  it('keeps tombstones immutable and bound to the correct tenant/root operation', async () => {
    const { id, operation } = await tombstone('PROPERTY_ID', randomUUID());
    await denied(
      () =>
        client.query(
          `UPDATE "PropertyIdentityReservation" SET state='ACTIVE',"operationId"=NULL,"retiredAt"=NULL WHERE "logicalPropertyId"=$1`,
          [id],
        ),
      'PROPERTY_IDENTITY_IMMUTABLE',
    );
    await denied(
      () =>
        client.query(
          'DELETE FROM "PropertyIdentityReservation" WHERE "logicalPropertyId"=$1',
          [id],
        ),
      'PROPERTY_IDENTITY_IMMUTABLE',
    );
    await denied(
      () =>
        client.query('DELETE FROM "PropertyDeletionOperation" WHERE id=$1', [
          operation,
        ]),
      'PROPERTY_TOMBSTONE_IMMUTABLE',
    );
    await denied(
      () =>
        client.query(
          'UPDATE "PropertyDeletionOperation" SET "propertyId"=$1 WHERE id=$2',
          [randomUUID(), operation],
        ),
      'PROPERTY_TOMBSTONE_IMMUTABLE',
    );
  });
  it.each(['READ COMMITTED', 'REPEATABLE READ'])(
    'serializes source contenders under %s',
    async (isolation) => {
      const a = await pool.connect();
      const b = await pool.connect();
      const value = randomUUID();
      try {
        await a.query('BEGIN');
        await b.query(`BEGIN ISOLATION LEVEL ${isolation}`);
        await b.query('SELECT count(*) FROM "PropertyIdentityReservation"');
        await a.query('SELECT property_identity_acquire($1,$2,$3,$4,$5,$6)', [
          tenant,
          randomUUID(),
          'SOURCE',
          'race-source',
          value,
          randomUUID(),
        ]);
        const contender = b.query(
          'SELECT property_identity_acquire($1,$2,$3,$4,$5,$6)',
          [tenant, randomUUID(), 'SOURCE', 'race-source', value, randomUUID()],
        );
        const assertion = expect(contender).rejects.toThrow(
          isolation === 'REPEATABLE READ'
            ? 'could not serialize'
            : 'PROPERTY_IDENTITY_RESERVED_SOURCE',
        );
        await a.query('COMMIT');
        await assertion;
      } finally {
        await a.query('ROLLBACK');
        await b.query('ROLLBACK');
        a.release();
        b.release();
      }
    },
  );
  it('automatic slug skips durable aliases; explicit slug returns sanitized HTTP conflict', async () => {
    const repo = new PropertyRepository(prisma);
    const slug = `${prefix}-auto`;
    const data = {
      tenantId: tenant,
      createdById: user,
      slug,
      city: 'Synthetic',
      title: 'Synthetic',
      propertyType: 'HOUSE' as const,
    };
    const initial = await repo.create(data);
    await repo.update(initial.id, tenant, { slug: `${slug}-moved` });
    await expect(repo.create(data)).rejects.toMatchObject({
      status: 409,
      response: { code: 'PROPERTY_IDENTITY_RESERVED_SLUG' },
    });
    expect((await repo.createWithGeneratedSlug(data)).slug).toBe(`${slug}-2`);
  });
  it('does not advance E2, register retirement or issue DELETE behind the fixed gate', async () => {
    const repo = new PropertyDeletionEngineRepository(prisma);
    await expect(
      prisma.$transaction((tx) =>
        repo.commitDeletion(
          tx,
          tenant,
          randomUUID(),
          randomUUID(),
          user,
          new Date(),
        ),
      ),
    ).rejects.toMatchObject({ code: 'E3_NOT_READY' });
    expect(
      await prisma.propertyIdentityReservation.count({
        where: { tenantId: tenant, state: 'RETIRED' },
      }),
    ).toBe(0);
  });

  it('supports the seed native upsert with the existing ID without extra reservations', async () => {
    const id = randomUUID();
    await root(id, 'seed-upsert');
    for (let attempt = 0; attempt < 2; attempt++)
      await client.query(
        `INSERT INTO "Property" (id,"tenantId","createdById",title,city,slug,"propertyType","updatedAt") VALUES ($1,$2,$3,'Updated seed','Synthetic','seed-upsert','HOUSE',now()) ON CONFLICT ("tenantId",slug) DO UPDATE SET title=EXCLUDED.title`,
        [id, tenant, user],
      );
    expect(
      (
        await client.query<{ n: number }>(
          'SELECT count(*)::int n FROM "PropertyIdentityReservation" WHERE "logicalPropertyId"=$1',
          [id],
        )
      ).rows[0].n,
    ).toBe(2);
  });

  it('rolls back a whole batch if one requested identity is retired', async () => {
    await tombstone('SLUG', 'batch-retired');
    const first = randomUUID();
    await denied(
      () =>
        client.query(
          `INSERT INTO "Property" (id,"tenantId","createdById",title,city,slug,"propertyType","updatedAt") VALUES ($1,$2,$3,'Batch','Synthetic','batch-legitimate','HOUSE',now()),($4,$2,$3,'Batch','Synthetic','batch-retired','HOUSE',now())`,
          [first, tenant, user, randomUUID()],
        ),
      'PROPERTY_IDENTITY_RESERVED_SLUG',
    );
    expect(
      (await client.query('SELECT id FROM "Property" WHERE id=$1', [first]))
        .rowCount,
    ).toBe(0);
    expect(
      (
        await client.query(
          'SELECT id FROM "PropertyIdentityReservation" WHERE "logicalPropertyId"=$1',
          [first],
        )
      ).rowCount,
    ).toBe(0);
  });

  it('rejects a retirement linked to another root or tenant', async () => {
    const { operation } = await tombstone('PROPERTY_ID', randomUUID());
    for (const targetTenant of [tenant, other]) {
      const id = randomUUID();
      await denied(
        () =>
          client.query(
            `INSERT INTO "PropertyIdentityReservation" (id,"tenantId",kind,namespace,"identityValue","identityDigest","logicalPropertyId",state,"operationId","retiredAt") VALUES ($1,$2,'PROPERTY_ID','',$1,property_identity_digest('PROPERTY_ID','',$1),$1,'RETIRED',$3,now())`,
            [id, targetTenant, operation],
          ),
        'PROPERTY_IDENTITY_RETIREMENT_CONTEXT',
      );
    }
  });

  it('converges concurrent automatic-slug creates to distinct legitimate identities', async () => {
    const repo = new PropertyRepository(prisma);
    const slug = `${prefix}-concurrent`;
    const data = {
      tenantId: tenant,
      createdById: user,
      slug,
      city: 'Synthetic',
      title: 'Synthetic',
      propertyType: 'HOUSE' as const,
    };
    const rows = await Promise.all([
      repo.createWithGeneratedSlug(data),
      repo.createWithGeneratedSlug(data),
      repo.createWithGeneratedSlug(data),
    ]);
    expect(rows.map((row) => row.slug).sort()).toEqual([
      slug,
      `${slug}-2`,
      `${slug}-3`,
    ]);
  });
});
