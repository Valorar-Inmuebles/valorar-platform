jest.mock('./property-recovery.repository', () => ({
  PropertyRecoveryRepository: class {},
}));
import { PropertyRecoveryService } from './property-recovery.service';
import {
  manifestV2,
  objectIdentity,
  RecoveryError,
} from './property-recovery.protocol';
import { storageDigest } from '../../storage/property-storage.types';
import { webDigest } from '../web/property-web.protocol';
import type { DeletionManifest } from '../engine/property-deletion-engine.types';

describe('post-commit recovery with simulated ports', () => {
  const resource = {
    resourceKey: 'a'.repeat(64),
    classification: 'OWNED_EXCLUSIVE' as const,
    allowedAction: 'DELETE_AFTER_DB_COMMIT' as const,
    state: 'NOT_STARTED' as const,
    backendId: 'backend',
    namespace: 'owned-v1',
    storageKey: 'owned-v1/intent.webp',
    generation: 'generation',
    imageIds: ['image'],
    evidence: {
      id: 'intent',
      digest: 'b'.repeat(64),
      source: 'CONTROLLED_UPLOAD',
      recordedAt: '2026-10-15T00:00:00.000Z',
    },
  };
  const manifest: DeletionManifest = {
    schemaVersion: 2,
    policyVersion: 'ownership-v1',
    tenantId: 'tenant',
    resources: [resource],
    propertyId: 'property',
    listingIds: [],
    priceIds: [],
    imageIds: ['image'],
    featureAssignmentIds: [],
    agentAccessIds: [],
    sourceRefIds: [],
  };
  const identity = objectIdentity(manifest, 'operation', resource);
  const repository = {
    claim: jest.fn(),
    snapshot: jest.fn(),
    heartbeat: jest.fn(),
    startResource: jest.fn(),
    record: jest.fn(),
    storageDone: jest.fn(),
    finish: jest.fn(),
    fail: jest.fn(),
  };
  const objects = { inspect: jest.fn(), deleteExact: jest.fn() };
  const caches = { withdraw: jest.fn() };
  const web = { tick: jest.fn() };
  const service = new PropertyRecoveryService(
    repository as never,
    objects,
    caches,
    web,
  );
  const observation = (state = 'ABSENT') => ({
    state,
    identityDigest: webDigest(identity),
    receiptDigest: 'c'.repeat(64),
    scope: 'SIMULATED',
  });
  beforeEach(() => {
    jest.resetAllMocks();
    repository.claim.mockResolvedValue({ id: 'operation' });
    repository.snapshot.mockResolvedValue({
      manifest,
      resources: [
        {
          id: 'resource',
          resourceKey: resource.resourceKey,
          cleanupState: 'NOT_STARTED',
        },
      ],
      destinations: [],
    });
    objects.inspect.mockResolvedValue(observation());
    caches.withdraw.mockResolvedValue({
      identityDigest: webDigest(identity),
      destinationsDigest: webDigest([]),
      receiptDigest: 'd'.repeat(64),
      scope: 'SIMULATED',
      outcome: 'VERIFIED',
    });
  });
  it('verifies absence and image caches even when a previous delete already succeeded', async () => {
    expect(await service.recover('tenant', 'operation')).toBe('COMPLETED');
    expect(objects.deleteExact).not.toHaveBeenCalled();
    expect(caches.withdraw).toHaveBeenCalledTimes(1);
    expect(web.tick).toHaveBeenCalledWith('tenant', 'operation');
    expect(repository.record).toHaveBeenCalledWith(
      { id: 'operation' },
      'resource',
      expect.objectContaining({
        outcome: 'ABSENT_AND_CACHES_VERIFIED',
        scope: 'SIMULATED',
      }),
    );
  });
  it('does not treat DELETE ACK as absence', async () => {
    objects.inspect.mockResolvedValue(observation('PRESENT'));
    expect(await service.recover('tenant', 'operation')).toBe('PENDING');
    expect(repository.record).not.toHaveBeenCalled();
    expect(repository.fail).toHaveBeenCalledWith(
      { id: 'operation' },
      'STORAGE_AMBIGUOUS',
    );
  });
  it('bounds an unresponsive adapter and never publishes late success', async () => {
    jest.useFakeTimers();
    try {
      objects.inspect.mockImplementation(() => new Promise(() => {}));
      const result = service.recover('tenant', 'operation');
      await jest.advanceTimersByTimeAsync(10001);
      expect(await result).toBe('PENDING');
      expect(repository.fail).toHaveBeenCalledWith(
        { id: 'operation' },
        'STORAGE_UNAVAILABLE',
      );
      expect(repository.record).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
  it.each([
    'UNKNOWN',
    'wrong-generation',
    'cache-pending',
    'wrong-destinations',
    'timeout',
    'lease-lost',
  ])('keeps %s pending without success evidence', async (failure) => {
    if (failure === 'UNKNOWN')
      objects.inspect.mockResolvedValue(observation('UNKNOWN'));
    if (failure === 'wrong-generation')
      objects.inspect.mockResolvedValue({
        ...observation(),
        identityDigest: 'e'.repeat(64),
      });
    if (failure === 'cache-pending')
      caches.withdraw.mockResolvedValue({ outcome: 'PENDING' });
    if (failure === 'wrong-destinations')
      caches.withdraw.mockResolvedValue({
        outcome: 'VERIFIED',
        identityDigest: webDigest(identity),
        destinationsDigest: webDigest(['other']),
      });
    if (failure === 'timeout')
      objects.inspect.mockRejectedValue(new Error('private://token/provider'));
    if (failure === 'lease-lost')
      repository.heartbeat.mockRejectedValue(new RecoveryError('LEASE_LOST'));
    expect(await service.recover('tenant', 'operation')).toBe('PENDING');
    expect(repository.finish).not.toHaveBeenCalled();
    expect(repository.record).not.toHaveBeenCalled();
    expect(JSON.stringify(repository.fail.mock.calls)).not.toContain('private');
  });
  it.each(['SHARED_RETAINED', 'EXTERNAL_REFERENCE', 'STATIC_DEMO'])(
    'never sends %s to storage or cache deletion',
    async (classification) => {
      repository.snapshot.mockResolvedValue({
        manifest: {
          ...manifest,
          resources: [{ ...resource, classification, allowedAction: 'RETAIN' }],
        },
        resources: [{ id: 'resource', resourceKey: resource.resourceKey }],
        destinations: [],
      });
      expect(await service.recover('tenant', 'operation')).toBe('COMPLETED');
      expect(objects.inspect).not.toHaveBeenCalled();
      expect(objects.deleteExact).not.toHaveBeenCalled();
      expect(caches.withdraw).not.toHaveBeenCalled();
    },
  );
  it('preserves E2 V2 hashes across PostgreSQL JSONB key reordering and rejects changes', () => {
    const reorder = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(reorder)
        : v && typeof v === 'object'
          ? Object.fromEntries(
              Object.entries(v)
                .reverse()
                .map(([k, x]) => [k, reorder(x)]),
            )
          : v;
    const hash = storageDigest(JSON.stringify(manifest));
    expect(manifestV2(reorder(manifest), hash)).toEqual(manifest);
    expect(() =>
      manifestV2({ ...manifest, propertyId: 'other' }, hash),
    ).toThrow('INVALID_MANIFEST');
    expect(() => manifestV2({ ...manifest, schemaVersion: 1 }, hash)).toThrow(
      'INVALID_MANIFEST',
    );
    expect(() =>
      objectIdentity(manifest, 'operation', {
        ...resource,
        storageKey: 'https://bucket/other',
      }),
    ).toThrow('OWNERSHIP_UNVERIFIED');
  });
  it('does no work without a claim or for an already recorded resource', async () => {
    repository.claim.mockResolvedValueOnce(null);
    expect(await service.recover('tenant', 'operation')).toBe('IDLE');
    repository.snapshot.mockResolvedValue({
      manifest,
      resources: [{ cleanupState: 'SUCCEEDED' }],
      destinations: [],
    });
    await service.recover('tenant', 'operation');
    expect(objects.inspect).not.toHaveBeenCalled();
  });
});
