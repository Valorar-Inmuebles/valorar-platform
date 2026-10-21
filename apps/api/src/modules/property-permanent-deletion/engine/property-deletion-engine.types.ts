import { ConflictException } from '@nestjs/common';
import type { StorageManifestResource } from '../../storage/property-storage-manifest';
import type {
  PropertyDeletionError,
  PropertyDeletionOperation,
} from '../../../../generated/prisma/client';

export class PropertyDeletionBlocked extends ConflictException {
  constructor(readonly code: PropertyDeletionError) {
    super({ code, message: 'La operación de eliminación no puede avanzar.' });
  }
}

export interface DeletionManifest {
  schemaVersion: 2;
  policyVersion: 'ownership-v1';
  tenantId: string;
  resources: StorageManifestResource[];
  propertyId: string;
  listingIds: string[];
  priceIds: string[];
  imageIds: string[];
  featureAssignmentIds: string[];
  agentAccessIds: string[];
  sourceRefIds: string[];
}

export function deletionOperationSummary(operation: PropertyDeletionOperation) {
  return {
    id: operation.id,
    tenantId: operation.tenantId,
    propertyId: operation.propertyId,
    state: operation.state,
    version: operation.version,
    attemptCount: operation.attemptCount,
    errorCode: operation.errorCode,
    createdAt: operation.createdAt,
    expiresAt: operation.expiresAt,
    dbDeletedAt: operation.dbDeletedAt,
    storageState: operation.storageState,
    webState: operation.webState,
    executionAvailable: false as const,
  };
}
