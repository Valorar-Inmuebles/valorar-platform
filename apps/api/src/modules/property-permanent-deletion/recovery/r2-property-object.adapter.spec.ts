jest.mock('@aws-sdk/client-s3', () => {
  class Command {
    constructor(readonly input: unknown) {}
  }
  return {
    S3Client: jest.fn(),
    HeadObjectCommand: class extends Command {},
    DeleteObjectCommand: class extends Command {},
  };
});
jest.mock('../../../prisma/prisma.service', () => ({
  PrismaService: class {},
}));
jest.mock('../../storage/storage.config', () => ({
  getStorageConfig: () => ({
    endpoint: 'https://fixture.r2.cloudflarestorage.com',
    bucket: 'isolated',
    region: 'auto',
    accessKeyId: 'test-only',
    secretAccessKey: 'test-only',
  }),
}));
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { R2PropertyObjectAdapter } from './r2-property-object.adapter';
import { PropertyRecoveryService } from './property-recovery.service';
import { storageDigest } from '../../storage/property-storage.types';
import {
  type ObjectIdentity,
  RecoveryError,
} from './property-recovery.protocol';

describe('R2 exact object boundary (mock transport, no DELETE)', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const key = `owned-v1/${id}.webp`;
  const contentDigest = 'a'.repeat(64);
  const requestHash = 'b'.repeat(64);
  const receiptDigest = 'c'.repeat(64);
  const backendId = storageDigest(
    JSON.stringify(['https://fixture.r2.cloudflarestorage.com/', 'isolated']),
  );
  const identity: ObjectIdentity = {
    tenantId: 'tenant-a',
    propertyId: 'property-a',
    operationId: 'operation-a',
    backendId,
    namespace: 'isolated',
    storageKey: key,
    generation: `acquisition-v1:${id}`,
    resourceKey: storageDigest(
      JSON.stringify(['object-v1', backendId, key, `acquisition-v1:${id}`]),
    ),
    evidenceDigest: storageDigest(
      JSON.stringify([requestHash, contentDigest, receiptDigest, true]),
    ),
  };
  const intent = {
    id,
    settledAt: new Date(),
    contentDigest,
    requestHash,
    receiptDigest,
    exclusive: true,
  };
  const findIntent = jest.fn();
  const findOperation = jest.fn();
  const findResource = jest.fn();
  const send = jest.fn((command: { input: Record<string, unknown> }) =>
    Promise.resolve({
      Metadata: {},
      ETag: String(command.input.Key),
      ContentLength: 8,
    }),
  );
  const adapter = new R2PropertyObjectAdapter({
    storageUploadIntent: { findFirst: findIntent },
    propertyDeletionOperation: { findFirst: findOperation },
    propertyDeletionResource: { findFirst: findResource },
  } as never);
  const metadata = {
    'valorar-acquisition-id': id,
    'valorar-tenant-id': 'tenant-a',
    'valorar-property-id': 'property-a',
    'valorar-content-sha256': contentDigest,
  };
  beforeEach(() => {
    jest.resetAllMocks();
    findIntent.mockResolvedValue(intent);
    findOperation.mockResolvedValue({ id: identity.operationId });
    findResource.mockResolvedValue({ id: 'resource-a' });
    send.mockResolvedValue({
      Metadata: metadata,
      ETag: 'etag',
      ContentLength: 8,
    });
    jest
      .mocked(S3Client)
      .mockImplementation(
        () => ({ send, destroy: jest.fn() }) as unknown as S3Client,
      );
  });

  it('only inspects the exact settled, exclusive, tenant-scoped acquisition', async () => {
    await expect(adapter.inspect(identity)).resolves.toMatchObject({
      state: 'PRESENT',
      scope: 'PROVIDER_VERIFIED',
      identityDigest: expect.any(String) as string,
    });
    expect(findIntent).toHaveBeenCalledWith({
      where: expect.objectContaining({
        tenantId: 'tenant-a',
        propertyId: 'property-a',
        origin: 'CONTROLLED_UPLOAD',
        state: 'SETTLED',
        exclusive: true,
      }) as object,
    });
    expect(send).toHaveBeenCalledTimes(1);
    const command = send.mock.calls[0]?.[0];
    expect(command).toMatchObject({
      input: { Bucket: 'isolated', Key: key },
    });
  });

  it('rejects foreign owners, pending uploads, shared resources and replacements before any delete', async () => {
    for (const invalid of [
      { ...identity, tenantId: 'tenant-b' },
      { ...identity, propertyId: 'property-b' },
      {
        ...identity,
        storageKey: 'owned-v1/22222222-2222-4222-8222-222222222222.webp',
      },
    ]) {
      await expect(adapter.inspect(invalid)).rejects.toMatchObject({
        code: 'STORAGE_AMBIGUOUS',
      });
      send.mockClear();
    }
    findIntent.mockResolvedValueOnce(null); // UPLOADING/foreign/shared cannot match.
    await expect(adapter.inspect(identity)).rejects.toMatchObject({
      code: 'STORAGE_AMBIGUOUS',
    });
    findResource.mockResolvedValueOnce(null);
    await expect(adapter.inspect(identity)).rejects.toMatchObject({
      code: 'STORAGE_AMBIGUOUS',
    });
    send.mockResolvedValueOnce({
      Metadata: { ...metadata, 'valorar-property-id': 'property-b' },
      ETag: 'etag',
      ContentLength: 8,
    });
    await expect(adapter.inspect(identity)).rejects.toMatchObject({
      code: 'STORAGE_AMBIGUOUS',
    });
  });

  it('does not turn a missing object or timeout into a verified deletion', async () => {
    send.mockRejectedValueOnce(
      Object.assign(new Error('missing'), { name: 'NotFound' }),
    );
    await expect(adapter.inspect(identity)).rejects.toMatchObject({
      code: 'STORAGE_UNAVAILABLE',
    });
    send.mockRejectedValueOnce(new Error('timeout'));
    await expect(adapter.inspect(identity)).rejects.toMatchObject({
      code: 'STORAGE_UNAVAILABLE',
    });
  });

  it('never sends unconditional DELETE even after a matching HEAD or retry', async () => {
    await adapter.inspect(identity);
    send.mockClear();
    const stableKey = `${identity.operationId}:${identity.resourceKey}`;
    await expect(
      adapter.deleteExact(identity, stableKey),
    ).rejects.toMatchObject({
      code: 'STORAGE_AMBIGUOUS',
    });
    await expect(
      adapter.deleteExact(identity, stableKey),
    ).rejects.toMatchObject({
      code: 'STORAGE_AMBIGUOUS',
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('keeps recovery pending across retries, without recording cleanup or issuing DELETE', async () => {
    const repository = {
      claim: jest.fn().mockResolvedValue({ id: identity.operationId }),
      snapshot: jest.fn().mockResolvedValue({
        manifest: {
          schemaVersion: 2,
          policyVersion: 'ownership-v1',
          tenantId: identity.tenantId,
          propertyId: identity.propertyId,
          resources: [
            {
              ...identity,
              classification: 'OWNED_EXCLUSIVE',
              allowedAction: 'DELETE_AFTER_DB_COMMIT',
              state: 'NOT_STARTED',
              imageIds: [id],
              evidence: {
                id,
                digest: identity.evidenceDigest,
                source: 'CONTROLLED_UPLOAD',
                recordedAt: new Date().toISOString(),
              },
            },
          ],
        },
        resources: [
          {
            id: 'resource-a',
            resourceKey: identity.resourceKey,
            cleanupState: 'NOT_STARTED',
          },
        ],
        destinations: [],
      }),
      heartbeat: jest.fn(),
      startResource: jest.fn(),
      record: jest.fn(),
      storageDone: jest.fn(),
      finish: jest.fn(),
      fail: jest.fn(),
    };
    const web = { tick: jest.fn() };
    const service = new PropertyRecoveryService(
      repository as never,
      adapter,
      {
        withdraw: jest.fn(),
      },
      web,
    );
    expect(await service.recover(identity.tenantId, identity.operationId)).toBe(
      'PENDING',
    );
    expect(await service.recover(identity.tenantId, identity.operationId)).toBe(
      'PENDING',
    );
    expect(repository.fail).toHaveBeenCalledTimes(2);
    expect(repository.record).not.toHaveBeenCalled();
    expect(repository.finish).not.toHaveBeenCalled();
    expect(web.tick).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(2); // HEAD only; no DELETE command.
  });

  describe('single-writer attested boundary (simulated R2 only)', () => {
    const resource = {
      id: 'resource-a',
      cleanupState: 'PENDING',
      cleanupEvidence: null as unknown,
    };
    const operation = {
      id: identity.operationId,
      recoveryLeaseToken: 'leased',
      recoveryLeaseUntil: new Date(Date.now() + 60000),
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      propertyDeletionOperation: {
        findFirst: jest.fn().mockResolvedValue(operation),
      },
      propertyDeletionResource: {
        findFirst: jest.fn().mockResolvedValue(resource),
        update: jest.fn(({ data }: { data: { cleanupEvidence: unknown } }) => {
          resource.cleanupEvidence = data.cleanupEvidence;
          return Promise.resolve(resource);
        }),
      },
    };
    const scopedPrisma = {
      storageUploadIntent: { findFirst: findIntent },
      propertyDeletionOperation: { findFirst: findOperation },
      propertyDeletionResource: { findFirst: findResource },
      $transaction: jest.fn((work: (value: typeof tx) => Promise<unknown>) =>
        work(tx),
      ),
    };
    const enabled = new R2PropertyObjectAdapter(scopedPrisma as never, true);
    const missing = () =>
      Object.assign(new Error('missing'), {
        $metadata: { httpStatusCode: 404 },
      });

    beforeEach(() => {
      resource.cleanupEvidence = null;
      operation.recoveryLeaseUntil = new Date(Date.now() + 60000);
      jest.clearAllMocks();
      scopedPrisma.$transaction.mockImplementation(
        (work: (value: typeof tx) => Promise<unknown>) => work(tx),
      );
      tx.propertyDeletionOperation.findFirst.mockResolvedValue(operation);
      tx.propertyDeletionResource.findFirst.mockResolvedValue(resource);
      findIntent.mockResolvedValue(intent);
      findResource.mockResolvedValue(resource);
      findOperation.mockResolvedValue(operation);
      send.mockResolvedValue({
        Metadata: metadata,
        ETag: 'etag',
        ContentLength: 8,
      });
      tx.propertyDeletionResource.update.mockImplementation(
        ({ data }: { data: { cleanupEvidence: unknown } }) => {
          resource.cleanupEvidence = data.cleanupEvidence;
          return Promise.resolve(resource);
        },
      );
    });

    it('records a pre-delete identity marker, sends one DELETE and verifies absence by HEAD', async () => {
      let absent = false;
      send.mockImplementation((command) => {
        if (command instanceof DeleteObjectCommand) {
          absent = true;
          return Promise.resolve({
            Metadata: {},
            ETag: 'etag',
            ContentLength: 8,
          });
        }
        return absent
          ? Promise.reject(missing())
          : Promise.resolve({
              Metadata: metadata,
              ETag: 'etag',
              ContentLength: 8,
            });
      });
      const stableKey = `${identity.operationId}:${identity.resourceKey}`;
      await enabled.deleteExact(identity, stableKey);
      expect(resource.cleanupEvidence).toMatchObject({
        outcome: 'DELETE_ISSUED',
      });
      await expect(enabled.inspect(identity)).resolves.toMatchObject({
        state: 'ABSENT',
        scope: 'PROVIDER_VERIFIED',
      });
      await enabled.deleteExact(identity, stableKey);
      expect(
        send.mock.calls.filter(([c]) => c instanceof DeleteObjectCommand),
      ).toHaveLength(1);
    });

    it('does not accept a bare 404, even under an attested writer boundary', async () => {
      send.mockRejectedValue(missing());
      await expect(enabled.inspect(identity)).rejects.toMatchObject({
        code: 'STORAGE_UNAVAILABLE',
      });
      expect(tx.propertyDeletionResource.update).not.toHaveBeenCalled();
    });

    it('recovers a lost DELETE response by a marked, verified absence without resending', async () => {
      let absent = false;
      send.mockImplementation((command) => {
        if (command instanceof DeleteObjectCommand) {
          absent = true;
          return Promise.reject(new Error('lost response'));
        }
        return absent
          ? Promise.reject(missing())
          : Promise.resolve({
              Metadata: metadata,
              ETag: 'etag',
              ContentLength: 8,
            });
      });
      const stableKey = `${identity.operationId}:${identity.resourceKey}`;
      await expect(
        enabled.deleteExact(identity, stableKey),
      ).rejects.toMatchObject({
        code: 'STORAGE_UNAVAILABLE',
      });
      expect(resource.cleanupEvidence).toMatchObject({
        outcome: 'DELETE_ISSUED',
      });
      await expect(enabled.inspect(identity)).resolves.toMatchObject({
        state: 'ABSENT',
      });
      await enabled.deleteExact(identity, stableKey);
      expect(
        send.mock.calls.filter(([c]) => c instanceof DeleteObjectCommand),
      ).toHaveLength(1);
    });

    it('resumes coordinator recovery after a lost DELETE response without repeating it', async () => {
      let absent = false;
      send.mockImplementation((command) => {
        if (command instanceof DeleteObjectCommand) {
          absent = true;
          return Promise.reject(new Error('lost response'));
        }
        return absent
          ? Promise.reject(missing())
          : Promise.resolve({
              Metadata: metadata,
              ETag: 'etag',
              ContentLength: 8,
            });
      });
      const repository = {
        claim: jest.fn().mockResolvedValue({ id: identity.operationId }),
        snapshot: jest.fn().mockResolvedValue({
          manifest: {
            schemaVersion: 2,
            policyVersion: 'ownership-v1',
            tenantId: identity.tenantId,
            propertyId: identity.propertyId,
            resources: [
              {
                ...identity,
                classification: 'OWNED_EXCLUSIVE',
                allowedAction: 'DELETE_AFTER_DB_COMMIT',
                state: 'NOT_STARTED',
                imageIds: [id],
                evidence: {
                  id,
                  digest: identity.evidenceDigest,
                  source: 'CONTROLLED_UPLOAD',
                  recordedAt: new Date().toISOString(),
                },
              },
            ],
          },
          resources: [
            {
              id: resource.id,
              resourceKey: identity.resourceKey,
              cleanupState: 'PENDING',
            },
          ],
          destinations: [],
        }),
        heartbeat: jest.fn(),
        startResource: jest.fn(),
        record: jest.fn(),
        storageDone: jest.fn(),
        finish: jest.fn(),
        fail: jest.fn(),
      };
      const caches = {
        withdraw: jest.fn(() =>
          Promise.reject(new RecoveryError('CACHE_PENDING')),
        ),
      };
      const web = { tick: jest.fn() };
      const service = new PropertyRecoveryService(
        repository as never,
        enabled,
        caches,
        web,
      );
      expect(
        await service.recover(identity.tenantId, identity.operationId),
      ).toBe('PENDING');
      expect(repository.fail).toHaveBeenLastCalledWith(
        { id: identity.operationId },
        'STORAGE_UNAVAILABLE',
      );
      expect(resource.cleanupEvidence).toMatchObject({
        outcome: 'DELETE_ISSUED',
      });
      await expect(enabled.inspect(identity)).resolves.toMatchObject({
        state: 'ABSENT',
      });
      expect(
        await service.recover(identity.tenantId, identity.operationId),
      ).toBe('PENDING');
      expect(repository.fail).toHaveBeenLastCalledWith(
        { id: identity.operationId },
        'CACHE_PENDING',
      );
      expect(repository.record).not.toHaveBeenCalled();
      expect(repository.finish).not.toHaveBeenCalled();
      expect(web.tick).not.toHaveBeenCalled();
      expect(
        send.mock.calls.filter(([c]) => c instanceof DeleteObjectCommand),
      ).toHaveLength(1);
    });

    it('refuses a replaced object or lost recovery lease before DELETE', async () => {
      send.mockResolvedValueOnce({
        Metadata: { ...metadata, 'valorar-property-id': 'other' },
        ETag: 'etag',
        ContentLength: 8,
      });
      await expect(
        enabled.deleteExact(
          identity,
          `${identity.operationId}:${identity.resourceKey}`,
        ),
      ).rejects.toMatchObject({ code: 'STORAGE_AMBIGUOUS' });
      expect(
        send.mock.calls.some(([c]) => c instanceof DeleteObjectCommand),
      ).toBe(false);
      operation.recoveryLeaseUntil = new Date(0);
      await expect(
        enabled.deleteExact(
          identity,
          `${identity.operationId}:${identity.resourceKey}`,
        ),
      ).rejects.toMatchObject({ code: 'LEASE_LOST' });
      expect(
        send.mock.calls.some(([c]) => c instanceof DeleteObjectCommand),
      ).toBe(false);
    });
  });
});
