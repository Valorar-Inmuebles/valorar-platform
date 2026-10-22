import { createHash } from 'node:crypto';

export const storageDigest = (value: string | Buffer) =>
  createHash('sha256').update(value).digest('hex');

export const imageLocatorDigest = (storageKey: string, url: string | null) =>
  storageDigest(JSON.stringify([storageKey, url]));

export interface StorageBackendIdentity {
  backendId: string;
  namespace: string;
}

export interface ControlledUploadReceipt extends StorageBackendIdentity {
  storageKey: string;
  contentDigest: string;
  generation: string;
  receiptDigest: string;
  createOnly: true;
}

/** A provider must finish one create-only request; ambiguous outcomes throw.
 * No retry, presigning, delete or HEAD-based settlement belongs in this port.
 */
export interface ControlledUploadPort {
  describeBackend(): StorageBackendIdentity;
  getPublicUrl(key: string): string;
  putCreateOnly(
    key: string,
    body: Buffer,
    mimeType: string,
    owner: { tenantId: string; propertyId: string },
  ): Promise<ControlledUploadReceipt>;
}
