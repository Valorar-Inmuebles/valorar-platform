import { PropertyDeletionBlocked } from './property-deletion-engine.types';

/** Fixed E2 barrier. No environment, tenant setting, SU or request can release it.
 * E3 must implement ownership + historical retention + tombstones + durable Web
 * invalidation, atomically with DB deletion, before replacing this barrier.
 */
export function assertPropertyDeletionExecutionReleased(): never {
  throw new PropertyDeletionBlocked('E3_NOT_READY');
}
