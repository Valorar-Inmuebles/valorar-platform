jest.mock('../../storage/storage.config', () => ({
  getStorageConfig: () => ({ publicUrl: 'https://images.example' }),
}));
import { PropertyImageCacheAdapter } from './property-image-cache.adapter';
import type {
  ObjectIdentity,
  PublicationDestination,
} from './property-recovery.protocol';
import { webDigest } from '../web/property-web.protocol';

describe('public image cache boundary (mock HTTP only)', () => {
  const identity: ObjectIdentity = {
    tenantId: 'tenant-a',
    propertyId: 'property-a',
    operationId: 'operation-a',
    resourceKey: 'a'.repeat(64),
    backendId: 'backend-a',
    namespace: 'bucket',
    storageKey: 'owned-v1/11111111-1111-4111-8111-111111111111.webp',
    generation: 'acquisition-v1:11111111-1111-4111-8111-111111111111',
    evidenceDigest: 'b'.repeat(64),
  };
  const destinations: PublicationDestination[] = [
    {
      siteId: 'site-a',
      deploymentId: 'v1',
      origins: ['https://site.example', 'https://alias.example'],
    },
    {
      siteId: 'site-b',
      deploymentId: 'v2',
      origins: ['https://other.example'],
    },
  ];
  const http = jest.fn();
  beforeEach(() => {
    jest.resetAllMocks();
    global.fetch = http as typeof fetch;
    http.mockResolvedValue({
      status: 404,
      headers: new Headers({
        'cache-control': 'public, no-store',
        'cdn-cache-control': 'no-store',
      }),
      body: { cancel: jest.fn().mockResolvedValue(undefined) },
    });
  });
  it('remains closed until the delivery policy of the complete image chain is attested', async () => {
    await expect(
      new PropertyImageCacheAdapter().withdraw(identity, destinations, 'key'),
    ).rejects.toMatchObject({ code: 'CACHE_PENDING' });
    expect(http).not.toHaveBeenCalled();
  });
  it('verifies the canonical URL without cache-busting and binds the receipt to all destinations', async () => {
    const adapter = new PropertyImageCacheAdapter(true);
    const receipt = await adapter.withdraw(identity, destinations, 'key');
    expect(http).toHaveBeenCalledWith(
      `https://images.example/${identity.storageKey}`,
      expect.objectContaining({ redirect: 'manual' }),
    );
    expect(receipt).toMatchObject({
      outcome: 'VERIFIED',
      scope: 'PROVIDER_VERIFIED',
      identityDigest: webDigest(identity),
      destinationsDigest: webDigest(destinations),
    });
    const other = await adapter.withdraw(
      identity,
      destinations.slice(0, 1),
      'key',
    );
    expect(other.destinationsDigest).not.toBe(receipt.destinationsDigest);
  });
  it.each([
    [200, { 'cache-control': 'no-store' }],
    [404, { 'cache-control': 'public, max-age=600' }],
    [404, { 'cache-control': 'no-store', 'cf-cache-status': 'HIT' }],
    [404, { 'cache-control': 'no-store', age: '20' }],
    [
      404,
      {
        'cache-control': 'no-store',
        'vercel-cdn-cache-control': 'max-age=100',
      },
    ],
  ])(
    'does not accept a stale, cacheable or non-404 image response (%s)',
    async (status, headers) => {
      http.mockResolvedValue({
        status,
        headers: new Headers(headers),
        body: null,
      });
      await expect(
        new PropertyImageCacheAdapter(true).withdraw(
          identity,
          destinations,
          'key',
        ),
      ).rejects.toMatchObject({ code: 'CACHE_PENDING' });
    },
  );
  it('rejects timeout and missing destinations', async () => {
    http.mockRejectedValue(new Error('timeout'));
    const adapter = new PropertyImageCacheAdapter(true);
    await expect(
      adapter.withdraw(identity, destinations, 'key'),
    ).rejects.toMatchObject({ code: 'CACHE_PENDING' });
    http.mockClear();
    await expect(adapter.withdraw(identity, [], 'key')).rejects.toMatchObject({
      code: 'CACHE_PENDING',
    });
    expect(http).not.toHaveBeenCalled();
  });
});
