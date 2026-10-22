import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ConflictException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  storageDigest,
  type ControlledUploadPort,
  type StorageBackendIdentity,
} from '../property-storage.types';
import { SIGNED_UPLOAD_URL_EXPIRES_SECONDS } from '../storage.constants';
import { getStorageConfig, isStorageConfigured } from '../storage.config';
import type {
  SignedUploadUrlResult,
  StorageService,
} from '../storage.interface';

@Injectable()
export class S3CompatibleStorageService
  implements StorageService, ControlledUploadPort
{
  private client: S3Client | null = null;
  private bucket: string | null = null;
  private publicUrlBase: string | null = null;
  private backend: StorageBackendIdentity | null = null;

  private ensureClient(): {
    client: S3Client;
    bucket: string;
    publicUrlBase: string;
  } {
    if (!this.client || !this.bucket || !this.publicUrlBase) {
      const config = getStorageConfig();

      this.client = new S3Client({
        region: config.region,
        endpoint: config.endpoint,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
        forcePathStyle: true,
        maxAttempts: 1,
      });
      this.bucket = config.bucket;
      this.publicUrlBase = config.publicUrl;
      this.backend = {
        backendId: storageDigest(
          JSON.stringify([new URL(config.endpoint).href, config.bucket]),
        ),
        namespace: config.bucket,
      };
    }

    return {
      client: this.client,
      bucket: this.bucket,
      publicUrlBase: this.publicUrlBase,
    };
  }

  async getSignedUploadUrl(
    storageKey: string,
    mimeType: string,
  ): Promise<SignedUploadUrlResult> {
    if (storageKey.startsWith('owned-v1/'))
      throw new ConflictException('El objeto requiere upload controlado.');
    const { client, bucket, publicUrlBase } = this.ensureClient();

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      ContentType: mimeType,
    });

    const uploadUrl = await getSignedUrl(client, command, {
      expiresIn: SIGNED_UPLOAD_URL_EXPIRES_SECONDS,
    });

    return {
      uploadUrl,
      storageKey,
      publicUrl: this.buildPublicUrl(storageKey, publicUrlBase),
    };
  }

  getPublicUrl(storageKey: string): string {
    if (isStorageConfigured()) {
      const { publicUrlBase } = this.ensureClient();
      return this.buildPublicUrl(storageKey, publicUrlBase);
    }

    const publicUrl = process.env.STORAGE_PUBLIC_URL?.trim()?.replace(
      /\/$/,
      '',
    );
    if (!publicUrl) {
      throw new Error('Storage public URL is not configured');
    }

    return this.buildPublicUrl(storageKey, publicUrl);
  }

  async deleteObject(storageKey: string): Promise<void> {
    if (storageKey.startsWith('owned-v1/'))
      throw new ConflictException('El objeto requiere eliminación coordinada.');
    const { client, bucket } = this.ensureClient();

    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      }),
    );
  }

  describeBackend(): StorageBackendIdentity {
    this.ensureClient();
    return { ...this.backend! };
  }

  async putCreateOnly(
    storageKey: string,
    body: Buffer,
    mimeType: string,
    owner: { tenantId: string; propertyId: string },
  ) {
    if (!/^owned-v1\/[a-f0-9-]{36}\.(jpg|png|webp|gif)$/.test(storageKey))
      throw new ConflictException('Key controlada inválida.');
    if (!owner?.tenantId || !owner.propertyId)
      throw new ConflictException('Titularidad de objeto requerida.');
    const { client, bucket } = this.ensureClient();
    const acquisitionId = storageKey.slice('owned-v1/'.length).split('.')[0];
    const contentDigest = storageDigest(body);
    const result = await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: body,
        ContentType: mimeType,
        ContentLength: body.length,
        ContentMD5: createHash('md5').update(body).digest('base64'),
        IfNoneMatch: '*',
        Metadata: {
          'valorar-acquisition-id': acquisitionId,
          'valorar-tenant-id': owner.tenantId,
          'valorar-property-id': owner.propertyId,
          'valorar-content-sha256': contentDigest,
        },
      }),
    );
    if (!result.ETag || !result.$metadata.requestId)
      throw new ConflictException('Recibo de storage incompleto.');
    return {
      ...this.describeBackend(),
      storageKey,
      contentDigest,
      createOnly: true as const,
      // This identifies an acquisition, not a provider-enforced immutable version.
      generation: result.VersionId ?? `acquisition-v1:${acquisitionId}`,
      receiptDigest: storageDigest(
        JSON.stringify([
          result.$metadata.requestId,
          result.ETag,
          result.VersionId ?? null,
        ]),
      ),
    };
  }

  private buildPublicUrl(storageKey: string, publicUrlBase: string): string {
    return `${publicUrlBase}/${storageKey}`;
  }
}
