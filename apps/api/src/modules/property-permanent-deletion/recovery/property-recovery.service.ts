import { PropertyRecoveryRepository } from './property-recovery.repository';
import {
  digestPattern,
  ObjectObservation,
  PropertyDeletionImageCachePort,
  PropertyDeletionObjectPort,
  objectIdentity,
  RecoveryError,
} from './property-recovery.protocol';
import { webDigest } from '../web/property-web.protocol';

async function bounded<T>(
  work: Promise<T>,
  code: 'STORAGE_UNAVAILABLE' | 'CACHE_PENDING',
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new RecoveryError(code)), 10000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Bound in Nest with fail-closed storage and image-delivery ports; no recovery
 * scheduler or execution gate is enabled until external boundaries are proven. */
export class PropertyRecoveryService {
  constructor(
    private readonly repository: PropertyRecoveryRepository,
    private readonly objects: PropertyDeletionObjectPort,
    private readonly caches: PropertyDeletionImageCachePort,
    private readonly web: {
      tick(tenantId: string, operationId: string): Promise<void>;
    },
  ) {}
  async recover(tenantId: string, operationId: string) {
    const op = await this.repository.claim(tenantId, operationId);
    if (!op) return 'IDLE' as const;
    try {
      const snapshot = await this.repository.snapshot(op);
      for (const resource of snapshot.resources) {
        if (resource.cleanupState === 'SUCCEEDED') continue;
        await this.repository.heartbeat(op);
        await this.repository.startResource(op, resource.id);
        const r = snapshot.manifest.resources.find(
          (item) => item.resourceKey === resource.resourceKey,
        )!;
        if (r.allowedAction === 'RETAIN') {
          await this.repository.record(op, resource.id, {
            resourceKey: r.resourceKey,
            outcome: 'RETAINED',
            evidenceDigest: r.evidence.digest,
          });
          continue;
        }
        const identity = objectIdentity(snapshot.manifest, op.id, r);
        const identityDigest = webDigest(identity);
        const observe = (proof: ObjectObservation) => {
          if (
            proof.identityDigest !== identityDigest ||
            !digestPattern.test(proof.receiptDigest) ||
            !['SIMULATED', 'PROVIDER_VERIFIED'].includes(proof.scope) ||
            !['PRESENT', 'ABSENT'].includes(proof.state)
          )
            throw new RecoveryError('STORAGE_AMBIGUOUS');
          return proof;
        };
        let proof = observe(
          await bounded(this.objects.inspect(identity), 'STORAGE_UNAVAILABLE'),
        );
        if (proof.state === 'PRESENT') {
          await this.repository.heartbeat(op);
          await bounded(
            this.objects.deleteExact(identity, `${op.id}:${r.resourceKey}`),
            'STORAGE_UNAVAILABLE',
          );
          proof = observe(
            await bounded(
              this.objects.inspect(identity),
              'STORAGE_UNAVAILABLE',
            ),
          );
        }
        if (proof.state !== 'ABSENT')
          throw new RecoveryError('STORAGE_AMBIGUOUS');
        await this.repository.heartbeat(op);
        const cache = await bounded(
          this.caches.withdraw(
            identity,
            snapshot.destinations,
            `${op.id}:${r.resourceKey}:cache`,
          ),
          'CACHE_PENDING',
        );
        if (
          cache.outcome !== 'VERIFIED' ||
          cache.identityDigest !== identityDigest ||
          cache.destinationsDigest !== webDigest(snapshot.destinations) ||
          !digestPattern.test(cache.receiptDigest) ||
          cache.scope !== proof.scope
        )
          throw new RecoveryError('CACHE_PENDING');
        await this.repository.record(op, resource.id, {
          resourceKey: r.resourceKey,
          outcome: 'ABSENT_AND_CACHES_VERIFIED',
          identityDigest,
          absenceReceipt: proof.receiptDigest,
          cacheReceipt: cache.receiptDigest,
          destinationsDigest: cache.destinationsDigest,
          scope: proof.scope,
        });
      }
      await this.repository.storageDone(op);
      await this.repository.heartbeat(op);
      try {
        await this.web.tick(tenantId, operationId);
      } catch {
        throw new RecoveryError('WEB_PENDING');
      }
      await this.repository.finish(op);
      return 'COMPLETED' as const;
    } catch (error) {
      await this.repository.fail(
        op,
        error instanceof RecoveryError ? error.code : 'STORAGE_UNAVAILABLE',
      );
      return 'PENDING' as const;
    }
  }
}
