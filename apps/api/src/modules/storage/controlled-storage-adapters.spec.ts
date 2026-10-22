jest.mock('@aws-sdk/client-s3', () => {
  class Command {
    constructor(readonly input: unknown) {}
  }
  return {
    S3Client: jest.fn(),
    PutObjectCommand: Command,
    DeleteObjectCommand: Command,
    HeadObjectCommand: Command,
    HeadBucketCommand: Command,
    ListObjectsV2Command: Command,
  };
});
jest.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl: jest.fn() }));
jest.mock('./storage.config', () => ({
  getStorageConfig: () => ({
    endpoint: 'https://independent.invalid',
    bucket: 'simulated',
    publicUrl: 'https://public.invalid',
    accessKeyId: 'fake',
    secretAccessKey: 'fake',
    region: 'auto',
  }),
  isStorageConfigured: () => true,
}));
import { S3Client } from '@aws-sdk/client-s3';
import { S3CompatibleStorageService } from './services/s3-compatible-storage.service';
import { createS3MigrationObjectStore } from '../migration-houzez/writer/s3-migration-object-store';
import { createCleanupR2Deleter } from '../migration-houzez/cleanup/r2-delete';
import { createS3MigrationObjectStore as createS3ObjectStore } from '../migration-developments/writer/s3-object-store';

describe('controlled namespace and create-only adapter — no network', () => {
  const send = jest.fn<
    Promise<{ ETag: string; $metadata: { requestId?: string } }>,
    [{ input: Record<string, unknown> }]
  >();
  const key = 'owned-v1/11111111-1111-4111-8111-111111111111.webp';
  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .mocked(S3Client)
      .mockImplementation(
        () => ({ send, destroy: jest.fn() }) as unknown as S3Client,
      );
    send.mockResolvedValue({
      ETag: 'opaque-etag',
      $metadata: { requestId: 'synthetic-request' },
    });
  });
  it('sends one conditional create with integrity check, without SDK retries', async () => {
    const storage = new S3CompatibleStorageService();
    const result = await storage.putCreateOnly(
      key,
      Buffer.from('synthetic'),
      'image/webp',
      { tenantId: 'tenant-a', propertyId: 'property-a' },
    );
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].input).toMatchObject({
      Key: key,
      Bucket: 'simulated',
      IfNoneMatch: '*',
      ContentLength: 9,
      Metadata: {
        'valorar-acquisition-id': '11111111-1111-4111-8111-111111111111',
        'valorar-tenant-id': 'tenant-a',
        'valorar-property-id': 'property-a',
      },
    });
    expect(send.mock.calls[0][0].input.ContentMD5).toBeTruthy();
    expect(jest.mocked(S3Client).mock.calls[0][0]).toMatchObject({
      maxAttempts: 1,
    });
    expect(result).toMatchObject({
      createOnly: true,
      namespace: 'simulated',
      storageKey: key,
    });
  });
  it('rejects ambiguous/incomplete receipts and never retries or deletes', async () => {
    send.mockResolvedValueOnce({ ETag: 'etag', $metadata: {} });
    await expect(
      new S3CompatibleStorageService().putCreateOnly(
        key,
        Buffer.from('synthetic'),
        'image/webp',
        { tenantId: 'tenant-a', propertyId: 'property-a' },
      ),
    ).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('blocks signing, removal and every legacy real adapter before any provider request', async () => {
    const storage = new S3CompatibleStorageService();
    await expect(
      storage.getSignedUploadUrl(key, 'image/webp'),
    ).rejects.toThrow();
    await expect(storage.deleteObject(key)).rejects.toThrow();
    const client = { send } as unknown as S3Client;
    const houzez = createS3MigrationObjectStore({
      client,
      bucket: 'simulated',
      publicUrlBase: 'https://public.invalid',
    });
    await expect(
      houzez.putObject({
        key,
        body: Buffer.from('test'),
        contentType: 'image/webp',
      }),
    ).rejects.toThrow('CONTROLLED_STORAGE_NAMESPACE');
    await expect(houzez.deleteObject(key)).rejects.toThrow(
      'CONTROLLED_STORAGE_NAMESPACE',
    );
    await expect(createCleanupR2Deleter().deleteObject(key)).rejects.toThrow(
      'CONTROLLED_STORAGE_NAMESPACE',
    );
    const developments = createS3ObjectStore({
      client,
      bucket: 'simulated',
      publicUrlBase: 'https://public.invalid',
    });
    await expect(
      developments.putObject({
        key,
        body: Buffer.from('test'),
        contentType: 'image/webp',
      }),
    ).rejects.toThrow('CONTROLLED_STORAGE_NAMESPACE');
    await expect(developments.deleteObject(key)).rejects.toThrow(
      'CONTROLLED_STORAGE_NAMESPACE',
    );
    expect(send).not.toHaveBeenCalled();
  });
});
