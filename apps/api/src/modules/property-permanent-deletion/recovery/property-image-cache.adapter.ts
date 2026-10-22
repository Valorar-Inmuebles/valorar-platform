import { Injectable } from '@nestjs/common';
import { getStorageConfig } from '../../storage/storage.config';
import { webDigest, safeOrigin } from '../web/property-web.protocol';
import {
  type ObjectIdentity,
  type PublicationDestination,
  type ImageCacheReceipt,
  type PropertyDeletionImageCachePort,
  RecoveryError,
} from './property-recovery.protocol';

/** Public property images use unoptimized Next Image URLs (no Next optimizer).
 * The only image delivery URL is STORAGE_PUBLIC_URL/key. A cache that does not
 * prove a non-cacheable 404 cannot issue a provider-verified receipt.
 */
@Injectable()
export class PropertyImageCacheAdapter implements PropertyDeletionImageCachePort {
  constructor(private readonly deliveryPolicyVerified = false) {}
  async withdraw(
    identity: ObjectIdentity,
    destinations: PublicationDestination[],
    _idempotencyKey: string,
  ): Promise<ImageCacheReceipt> {
    void _idempotencyKey;
    try {
      // One edge probe cannot establish the policy of every CDN POP. Until
      // STORAGE_PUBLIC_URL and its entire delivery chain have been certified
      // no-store, no probe can authorize a durable cleanup receipt.
      if (
        !this.deliveryPolicyVerified ||
        !destinations.length ||
        !/^owned-v1\/[a-f0-9-]{36}\.(jpg|png|webp|gif)$/.test(
          identity.storageKey,
        )
      )
        throw new RecoveryError('CACHE_PENDING');
      const sites = new Set<string>();
      for (const site of destinations) {
        if (
          !site.siteId ||
          !site.deploymentId ||
          !site.origins.length ||
          sites.has(site.siteId)
        )
          throw new RecoveryError('CACHE_PENDING');
        sites.add(site.siteId);
        for (const origin of site.origins) safeOrigin(origin);
      }
      const base = new URL(getStorageConfig().publicUrl);
      if (
        base.protocol !== 'https:' ||
        base.username ||
        base.password ||
        base.search ||
        base.hash ||
        !base.hostname
      )
        throw new RecoveryError('CACHE_PENDING');
      const url = `${base.href.replace(/\/$/, '')}/${identity.storageKey}`;
      // Normal GET, no cache buster or no-cache request header: those would
      // conceal an ordinary user's stale response. Never follow redirects.
      const response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      await response.body?.cancel();
      const headers = response.headers;
      if (
        response.status !== 404 ||
        ![
          'cache-control',
          'cdn-cache-control',
          'vercel-cdn-cache-control',
        ].every((name) => {
          const value = headers.get(name);
          return !value || /(?:^|,)\s*no-store\s*(?:,|$)/i.test(value);
        }) ||
        !/\bno-store\b/i.test(headers.get('cache-control') ?? '') ||
        ['cf-cache-status', 'x-vercel-cache', 'x-nextjs-cache'].some((name) =>
          /^(HIT|STALE|UPDATING|REVALIDATED)$/i.test(headers.get(name) ?? ''),
        ) ||
        (headers.has('age') && Number(headers.get('age')) > 0)
      )
        throw new RecoveryError('CACHE_PENDING');
      return {
        identityDigest: webDigest(identity),
        destinationsDigest: webDigest(destinations),
        receiptDigest: webDigest({
          protocol: 'public-image-no-store-v1',
          identity,
          destinations,
          url,
          status: response.status,
          cacheControl: headers.get('cache-control'),
        }),
        scope: 'PROVIDER_VERIFIED',
        outcome: 'VERIFIED',
      };
    } catch {
      throw new RecoveryError('CACHE_PENDING');
    }
  }
}
