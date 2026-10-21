/** Test-only, single-run acquisition allowlist. Never a production object port. */
import { randomUUID } from 'node:crypto';
import {
  S3Client,
  HeadBucketCommand,
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import {
  ObjectIdentity,
  PropertyDeletionObjectPort,
  RecoveryError,
} from '../src/modules/property-permanent-deletion/recovery/property-recovery.protocol';
import { storageDigest } from '../src/modules/storage/property-storage.types';
import { webDigest } from '../src/modules/property-permanent-deletion/web/property-web.protocol';

export class RunOwnedR2Fixture implements PropertyDeletionObjectPort {
  readonly bucket = 'valorar-development';
  readonly backendId: string;
  readonly publicBase: string;
  private readonly client: S3Client;
  private acquisition?: {
    key: string;
    nonce: string;
    etag: string;
    size: number;
    contentDigest: string;
    generation: string;
    receiptDigest: string;
  };
  private issued = false;
  private identity?: ObjectIdentity;
  private deleting = false;
  deleteAttempts = 0;
  injectLostDeleteReply = true;

  constructor(
    env: Record<string, string>,
    private readonly tenantId: string,
    private readonly propertyId: string,
  ) {
    const endpoint = new URL(env.STORAGE_ENDPOINT);
    const publicUrl = new URL(env.STORAGE_PUBLIC_URL);
    if (
      env.NODE_ENV !== 'development' ||
      env.VALORAR_DATABASE_ENV !== 'development' ||
      env.STORAGE_BUCKET !== this.bucket ||
      endpoint.protocol !== 'https:' ||
      !/^[a-z0-9]+\.r2\.cloudflarestorage\.com$/i.test(endpoint.hostname) ||
      endpoint.pathname !== '/' ||
      endpoint.search ||
      endpoint.hash ||
      endpoint.username ||
      endpoint.password ||
      publicUrl.protocol !== 'https:' ||
      !publicUrl.hostname.endsWith('.r2.dev') ||
      publicUrl.pathname !== '/' ||
      publicUrl.search ||
      publicUrl.hash ||
      publicUrl.username ||
      publicUrl.password ||
      !env.STORAGE_ACCESS_KEY_ID ||
      !env.STORAGE_SECRET_ACCESS_KEY
    )
      throw new Error('R2_FIXTURE_CONFIGURATION');
    this.backendId = storageDigest(
      JSON.stringify([endpoint.href, this.bucket]),
    );
    this.publicBase = publicUrl.origin;
    this.client = new S3Client({
      endpoint: endpoint.href,
      region: 'auto',
      credentials: {
        accessKeyId: env.STORAGE_ACCESS_KEY_ID,
        secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
      },
      forcePathStyle: true,
      maxAttempts: 1,
    });
  }
  private options() {
    return { abortSignal: AbortSignal.timeout(8000) };
  }
  async preflight() {
    await this.client.send(
      new HeadBucketCommand({ Bucket: this.bucket }),
      this.options(),
    );
  }
  async acquire(intentId: string, bytes: Buffer) {
    if (this.issued || !/^[a-f0-9-]{36}$/.test(intentId))
      throw new Error('R2_FIXTURE_ALREADY_ISSUED');
    this.issued = true;
    const key = `owned-v1/${intentId}.png`,
      nonce = randomUUID();
    // Log only the new locator before PUT, so an ambiguous acquisition can be
    // reconciled manually. Never retry or automatically delete an uncertain PUT.
    console.info(
      JSON.stringify({ fixtureBucket: this.bucket, fixtureKey: key }),
    );
    const contentDigest = storageDigest(bytes);
    const put = await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: bytes,
        ContentType: 'image/png',
        CacheControl: 'no-store',
        IfNoneMatch: '*',
        Metadata: { 'uat-nonce': nonce, 'content-sha256': contentDigest },
      }),
      this.options(),
    );
    if (!put.ETag) throw new Error('R2_FIXTURE_MISSING_RECEIPT');
    const generation = `uat-acquisition:${nonce}`;
    this.acquisition = {
      key,
      nonce,
      size: bytes.length,
      etag: put.ETag,
      contentDigest,
      generation,
      receiptDigest: webDigest({
        key,
        nonce,
        etag: put.ETag,
        size: bytes.length,
        contentDigest,
        requestId: put.$metadata.requestId ?? null,
      }),
    };
    if ((await this.headExact()) !== 'PRESENT')
      throw new RecoveryError('OWNERSHIP_UNVERIFIED');
    return { ...this.acquisition };
  }
  bind(identity: ObjectIdentity) {
    const a = this.acquisition;
    if (
      !a ||
      identity.tenantId !== this.tenantId ||
      identity.propertyId !== this.propertyId ||
      identity.backendId !== this.backendId ||
      identity.namespace !== this.bucket ||
      identity.storageKey !== a.key ||
      identity.generation !== a.generation ||
      (this.identity && webDigest(this.identity) !== webDigest(identity))
    )
      throw new RecoveryError('OWNERSHIP_UNVERIFIED');
    this.identity = { ...identity };
  }
  private assertIdentity(identity: ObjectIdentity) {
    if (!this.identity || webDigest(identity) !== webDigest(this.identity))
      throw new RecoveryError('OWNERSHIP_UNVERIFIED');
  }
  private async headExact(): Promise<'PRESENT' | 'ABSENT'> {
    const a = this.acquisition;
    if (!a) throw new RecoveryError('OWNERSHIP_UNVERIFIED');
    try {
      const h = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: a.key }),
        this.options(),
      );
      if (
        h.ETag !== a.etag ||
        h.ContentLength !== a.size ||
        h.Metadata?.['uat-nonce'] !== a.nonce ||
        h.Metadata?.['content-sha256'] !== a.contentDigest ||
        h.CacheControl !== 'no-store'
      )
        throw new RecoveryError('OWNERSHIP_UNVERIFIED');
      return 'PRESENT';
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        '$metadata' in error &&
        (error as { $metadata?: { httpStatusCode?: number } }).$metadata
          ?.httpStatusCode === 404
      )
        return 'ABSENT';
      throw error instanceof RecoveryError
        ? error
        : new RecoveryError('STORAGE_UNAVAILABLE');
    }
  }
  async inspect(identity: ObjectIdentity) {
    this.assertIdentity(identity);
    const state = await this.headExact();
    return {
      identityDigest: webDigest(identity),
      state,
      receiptDigest: webDigest({
        identity,
        state,
        acquisition: this.acquisition!.receiptDigest,
        observedAt: new Date().toISOString(),
      }),
      scope: 'PROVIDER_VERIFIED' as const,
    };
  }
  async deleteExact(identity: ObjectIdentity, idempotencyKey: string) {
    this.assertIdentity(identity);
    if (
      idempotencyKey !== `${identity.operationId}:${identity.resourceKey}` ||
      this.deleting
    )
      throw new RecoveryError('CONTEXT');
    this.deleting = true;
    try {
      if ((await this.headExact()) === 'ABSENT') return;
      if (this.deleteAttempts) throw new RecoveryError('STORAGE_AMBIGUOUS');
      this.deleteAttempts++;
      // Explicit single-run fixture authorization; not a general deleteExact
      // implementation. ETag alone does not authorize this ordinary DELETE.
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: this.acquisition!.key,
        }),
        this.options(),
      );
      if (this.injectLostDeleteReply) {
        this.injectLostDeleteReply = false;
        throw new RecoveryError('STORAGE_UNAVAILABLE');
      }
    } finally {
      this.deleting = false;
    }
  }
  async publicProbe(expected: 200 | 404) {
    if (!this.acquisition) throw new RecoveryError('OWNERSHIP_UNVERIFIED');
    const response = await fetch(`${this.publicBase}/${this.acquisition.key}`, {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (
      response.status !== expected ||
      /^(HIT|STALE)$/i.test(response.headers.get('cf-cache-status') ?? '')
    )
      throw new RecoveryError('CACHE_PENDING');
    if (expected === 200) {
      if (
        !response.headers.get('cache-control')?.includes('no-store') ||
        storageDigest(Buffer.from(await response.arrayBuffer())) !==
          this.acquisition.contentDigest
      )
        throw new RecoveryError('CACHE_PENDING');
    } else await response.body?.cancel();
    return webDigest({
      key: this.acquisition.key,
      status: response.status,
      checkedAt: new Date().toISOString(),
    });
  }
  close() {
    this.client.destroy();
  }
}
