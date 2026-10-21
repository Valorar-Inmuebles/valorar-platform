/** Informative E1 contracts. Neither a capability nor eligibility permits execution. */
export interface PropertyDeletionConfiguration {
  tenantId: string;
  capability: "property.permanent_delete";
  enabled: boolean;
  version: number;
}

export interface UpdatePropertyDeletionCapability {
  enabled: boolean;
  expectedVersion: number;
}

export interface PropertyDeletionCapability extends PropertyDeletionConfiguration {
  roleAllowed: boolean;
  effective: boolean;
  executionAvailable: false;
}

export type PropertyDeletionBlockReason =
  | "CAPABILITY_DISABLED"
  | "PROPERTY_ACTIVE"
  | "HAS_LINKED_CONTRACTS";

export interface PropertyDeletionEligibility {
  propertyId: string;
  tenantId: string;
  eligible: boolean;
  reasons: PropertyDeletionBlockReason[];
  capabilityVersion: number;
  executionAvailable: false;
  pendingChecks: string[];
}

export interface PropertyDeletionOperationSummary {
  id: string;
  tenantId: string;
  propertyId: string;
  state:
    | "PREPARED"
    | "DB_DELETED"
    | "STORAGE_PENDING"
    | "COMPLETED"
    | "FAILED"
    | "ABORTED";
  version: number;
  attemptCount: number;
  errorCode: string | null;
  createdAt: string;
  expiresAt: string;
  dbDeletedAt: string | null;
  storageState: "NOT_STARTED" | "PENDING" | "SUCCEEDED" | "FAILED";
  webState: "NOT_STARTED" | "PENDING" | "SUCCEEDED" | "FAILED";
  executionAvailable: false;
}

export interface PropertyDeletionReview {
  propertyId: string;
  eligible: boolean;
  capabilityEnabled: boolean;
  reasons: string[];
  executionAvailable: false;
  executionBlock: "E3_NOT_READY";
  counts: {
    images: number;
    listings: number;
    prices: number;
    retainedResources: number;
    ownedResources: number;
  } | null;
  latestOperation: PropertyDeletionOperationSummary | null;
}
