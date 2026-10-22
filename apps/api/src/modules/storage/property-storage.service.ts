import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PropertyStorageRepository } from './property-storage.repository';
import { storageDigest } from './property-storage.types';
import { S3CompatibleStorageService } from './services/s3-compatible-storage.service';
import {
  assertAllowedImageMimeType,
  buildPropertyImageStorageKey,
  resolveImageExtension,
} from './utils/storage-key.util';
import { MAX_PROPERTY_IMAGE_FILE_SIZE_BYTES } from './storage.constants';

@Injectable()
export class PropertyStorageService {
  constructor(
    private readonly repository: PropertyStorageRepository,
    private readonly storage: S3CompatibleStorageService,
  ) {}

  async issueSigned(tenantId: string, propertyId: string, mimeType: string) {
    const id = randomUUID();
    const storageKey = buildPropertyImageStorageKey(
      tenantId,
      propertyId,
      mimeType,
    );
    await this.repository.issue({
      id,
      tenantId,
      propertyId,
      ...this.storage.describeBackend(),
      storageKey,
      publicUrl: this.storage.getPublicUrl(storageKey),
      mimeType,
      origin: 'SIGNED_PUT',
      requestKeyHash: storageDigest(id),
      requestHash: storageDigest(JSON.stringify([propertyId, mimeType, id])),
    });
    // A signing failure also retains the intention. No automatic expiry certification.
    return this.storage.getSignedUploadUrl(storageKey, mimeType);
  }

  async upload(
    tenantId: string,
    propertyId: string,
    operationKey: string,
    mimeType: string,
    bytes: Buffer,
  ) {
    if (
      !/^[a-zA-Z0-9_-]{16,128}$/.test(operationKey ?? '') ||
      !propertyId ||
      !bytes?.length ||
      bytes.length > MAX_PROPERTY_IMAGE_FILE_SIZE_BYTES
    )
      throw new BadRequestException('Upload inválido.');
    const content = Buffer.from(bytes);
    const extension = resolveImageExtension(
      assertAllowedImageMimeType(mimeType),
    );
    const contentDigest = storageDigest(content);
    const backend = this.storage.describeBackend();
    const id = randomUUID();
    const storageKey = `owned-v1/${id}.${extension}`;
    const intent = await this.repository.issue({
      id,
      tenantId,
      propertyId,
      ...backend,
      storageKey,
      publicUrl: this.storage.getPublicUrl(storageKey),
      origin: 'CONTROLLED_UPLOAD',
      mimeType,
      fileSize: content.length,
      contentDigest,
      exclusive: true,
      requestKeyHash: storageDigest(operationKey),
      requestHash: storageDigest(
        JSON.stringify([propertyId, backend, mimeType, contentDigest]),
      ),
    });
    if (intent.state === 'SETTLED')
      return this.repository.replay(tenantId, propertyId, intent.id);
    await this.repository.claim(tenantId, propertyId, intent.id);
    const receipt = await this.storage.putCreateOnly(
      intent.storageKey,
      content,
      mimeType,
      { tenantId, propertyId },
    );
    if (
      !receipt.createOnly ||
      receipt.backendId !== intent.backendId ||
      receipt.namespace !== intent.namespace ||
      receipt.storageKey !== intent.storageKey ||
      receipt.contentDigest !== contentDigest ||
      !receipt.generation ||
      !/^[a-f0-9]{64}$/.test(receipt.receiptDigest)
    )
      throw new ConflictException(
        'El recibo no acredita la finalización del upload.',
      );
    return this.repository.settle(tenantId, propertyId, intent.id, {
      receiptDigest: receipt.receiptDigest,
      generation: receipt.generation,
    });
  }
}
