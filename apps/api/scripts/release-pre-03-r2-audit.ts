/** RELEASE-PRE-03. Read-only S3 calls: ListObjectsV2, HeadObject, GetObject. */
import { createHash } from 'node:crypto';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statfsSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spawnSync } from 'node:child_process';
import { parse } from 'dotenv';
import {
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  S3Client,
  type HeadObjectCommandOutput,
} from '@aws-sdk/client-s3';

const home = 'F:/cursor/valorar-platform-backups/release-pre-03-r2-20261229';
type Entry = {
  key: string;
  size: number;
  etag: string | null;
  modified: string | null;
  contentType: string | null;
  metadata: Record<string, string>;
};
const sha = (value: Buffer | string) =>
  createHash('sha256').update(value).digest('hex');
const manifestPath = resolve(home, 'inventory-private.json');
let stage = 'start';

async function main() {
  const phase = process.argv[2];
  if (
    ![
      'inventory',
      'backup',
      'verify',
      'post-inventory',
      'metadata-extra',
    ].includes(phase) ||
    process.argv.length !== 3
  )
    throw new Error('invalid_phase');
  stage = 'credential_parse';
  const vars = parse(
    readFileSync('F:/cursor/valorar-private/production-r2-audit.env'),
  );
  const bucket = vars.R2_AUDIT_BUCKET;
  const endpoint = vars.R2_AUDIT_ENDPOINT;
  if (
    !endpoint ||
    bucket !== 'valorarinmuebles-images-prod' ||
    !vars.R2_AUDIT_ACCESS_KEY_ID ||
    !vars.R2_AUDIT_SECRET_ACCESS_KEY
  )
    throw new Error('r2_credential_or_bucket_mismatch');
  // The private variable can be either the Cloudflare account ID or its HTTPS
  // S3 endpoint. Never interpolate unvalidated text into a request target.
  const url = new URL(
    /^[a-f0-9]{32}$/.test(endpoint)
      ? `https://${endpoint}.r2.cloudflarestorage.com`
      : endpoint,
  );
  if (
    url.protocol !== 'https:' ||
    !/^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(url.hostname) ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error('r2_endpoint_mismatch');
  const client = new S3Client({
    endpoint: url.origin,
    region: 'auto',
    forcePathStyle: true,
    credentials: {
      accessKeyId: vars.R2_AUDIT_ACCESS_KEY_ID,
      secretAccessKey: vars.R2_AUDIT_SECRET_ACCESS_KEY,
    },
    maxAttempts: 2,
  });
  try {
    if (phase === 'inventory') {
      stage = 'directory_acl';
      if (existsSync(home) && readdirSync(home).length)
        throw new Error('private_backup_directory_already_contains_data');
      // Create only outside the repository, then restrict the ACL before listing.
      if (!existsSync(home)) mkdirSync(home, { recursive: false, mode: 0o700 });
      const acl = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          '$p="F:\\cursor\\valorar-platform-backups\\release-pre-03-r2-20261229"; ' +
            '$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value; ' +
            '& icacls.exe $p /inheritance:r *> $null; ' +
            '& icacls.exe $p /grant:r ("*"+$sid+":(OI)(CI)F") ' +
            '"*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" *> $null; ' +
            'if($LASTEXITCODE -ne 0){exit 1}',
        ],
        { encoding: 'utf8' },
      );
      if (acl.status !== 0) throw new Error('r2_private_directory_acl_failed');
      let cursor: string | undefined;
      const entries: Entry[] = [];
      let pages = 0;
      do {
        stage = 'list_objects';
        const page = await client.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            MaxKeys: 1000,
            ContinuationToken: cursor,
          }),
        );
        pages++;
        for (const item of page.Contents ?? []) {
          if (typeof item.Key !== 'string' || typeof item.Size !== 'number')
            throw new Error('r2_inventory_missing_fields');
          entries.push({
            key: item.Key,
            size: item.Size,
            etag: item.ETag ?? null,
            modified: item.LastModified?.toISOString() ?? null,
            contentType: null,
            metadata: {},
          });
        }
        cursor = page.IsTruncated ? page.NextContinuationToken : undefined;
        if (page.IsTruncated && !cursor)
          throw new Error('r2_inventory_truncated_without_token');
      } while (cursor);
      if (new Set(entries.map((row) => row.key)).size !== entries.length)
        throw new Error('r2_duplicate_keys_across_pages');
      for (const entry of entries) {
        stage = 'head_objects';
        const head = await client.send(
          new HeadObjectCommand({ Bucket: bucket, Key: entry.key }),
        );
        if (
          Number(head.ContentLength) !== entry.size ||
          (entry.etag && head.ETag !== entry.etag)
        )
          throw new Error('r2_object_changed_during_inventory');
        entry.contentType = head.ContentType ?? null;
        entry.metadata = head.Metadata ?? {};
      }
      stage = 'inventory_manifest';
      const totalBytes = entries.reduce((n, item) => n + item.size, 0);
      const disk = statfsSync(home);
      const freeBytes = disk.bavail * disk.bsize;
      const manifest = {
        bucket,
        endpointHost: url.hostname,
        collectedAt: new Date().toISOString(),
        pages,
        totalBytes,
        objects: entries,
      };
      writeFileSync(manifestPath, JSON.stringify(manifest), {
        flag: 'wx',
        mode: 0o600,
      });
      process.stdout.write(
        JSON.stringify({
          phase,
          objects: entries.length,
          totalBytes,
          pages,
          headRequests: entries.length,
          availableBytes: freeBytes,
          enoughSpace: freeBytes > totalBytes * 2 + 1024 ** 3,
          manifestSha256: sha(readFileSync(manifestPath)),
        }) + '\n',
      );
    } else {
      if (!existsSync(manifestPath)) throw new Error('r2_inventory_missing');
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        bucket: string;
        endpointHost: string;
        objects: Entry[];
        totalBytes: number;
      };
      if (manifest.bucket !== bucket || manifest.endpointHost !== url.hostname)
        throw new Error('r2_inventory_destination_mismatch');
      if (phase === 'metadata-extra') {
        stage = 'head_metadata_extra';
        const records: Array<Record<string, string | null>> = [];
        for (const item of manifest.objects) {
          let head: HeadObjectCommandOutput | undefined;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              head = await client.send(
                new HeadObjectCommand({ Bucket: bucket, Key: item.key }),
              );
              break;
            } catch (error) {
              if (attempt === 2) throw error;
              await new Promise((done) =>
                setTimeout(done, 500 * (attempt + 1)),
              );
            }
          }
          if (!head) throw new Error('r2_head_retry_exhausted');
          if (
            head.ContentLength !== item.size ||
            head.ETag !== item.etag ||
            head.ContentType !== item.contentType ||
            JSON.stringify(head.Metadata ?? {}) !==
              JSON.stringify(item.metadata)
          )
            throw new Error('r2_metadata_changed_since_inventory');
          records.push({
            key: item.key,
            cacheControl: head.CacheControl ?? null,
            contentDisposition: head.ContentDisposition ?? null,
            contentEncoding: head.ContentEncoding ?? null,
            contentLanguage: head.ContentLanguage ?? null,
            expires: head.Expires?.toISOString() ?? null,
            websiteRedirectLocation: head.WebsiteRedirectLocation ?? null,
            storageClass: head.StorageClass ?? null,
          });
        }
        const path = resolve(home, 'metadata-extra-private.json');
        writeFileSync(path, JSON.stringify(records), {
          flag: 'wx',
          mode: 0o600,
        });
        process.stdout.write(
          JSON.stringify({
            phase,
            objects: records.length,
            withAdditionalFields: records.filter((row) =>
              Object.entries(row).some(
                ([field, value]) => field !== 'key' && value !== null,
              ),
            ).length,
            manifestSha256: sha(readFileSync(path)),
          }) + '\n',
        );
        return;
      }
      if (phase === 'post-inventory') {
        stage = 'post_list_objects';
        let cursor: string | undefined;
        let pages = 0;
        const after: Entry[] = [];
        do {
          const page = await client.send(
            new ListObjectsV2Command({
              Bucket: bucket,
              MaxKeys: 1000,
              ContinuationToken: cursor,
            }),
          );
          pages++;
          for (const item of page.Contents ?? []) {
            if (typeof item.Key !== 'string' || typeof item.Size !== 'number')
              throw new Error('r2_inventory_missing_fields');
            after.push({
              key: item.Key,
              size: item.Size,
              etag: item.ETag ?? null,
              modified: item.LastModified?.toISOString() ?? null,
              contentType: null,
              metadata: {},
            });
          }
          cursor = page.IsTruncated ? page.NextContinuationToken : undefined;
          if (page.IsTruncated && !cursor)
            throw new Error('r2_inventory_truncated_without_token');
        } while (cursor);
        if (new Set(after.map((row) => row.key)).size !== after.length)
          throw new Error('r2_duplicate_keys_across_pages');
        const baseline = new Map(manifest.objects.map((row) => [row.key, row]));
        const current = new Map(after.map((row) => [row.key, row]));
        const added = after.filter((row) => !baseline.has(row.key));
        const missing = manifest.objects.filter((row) => !current.has(row.key));
        const changed = after.filter((row) => {
          const before = baseline.get(row.key);
          return (
            before &&
            (before.size !== row.size ||
              before.etag !== row.etag ||
              before.modified !== row.modified)
          );
        });
        const path = resolve(home, 'post-inventory-private.json');
        writeFileSync(
          path,
          JSON.stringify({
            collectedAt: new Date().toISOString(),
            pages,
            objects: after,
            added: added.map((row) => row.key),
            missing: missing.map((row) => row.key),
            changed: changed.map((row) => row.key),
          }),
          { flag: 'wx', mode: 0o600 },
        );
        process.stdout.write(
          JSON.stringify({
            phase,
            objects: after.length,
            totalBytes: after.reduce((sum, row) => sum + row.size, 0),
            added: added.length,
            missing: missing.length,
            changed: changed.length,
            postManifestSha256: sha(readFileSync(path)),
          }) + '\n',
        );
        return;
      }
      const disk = statfsSync(home);
      if (
        phase === 'backup' &&
        disk.bavail * disk.bsize < manifest.totalBytes * 2 + 1024 ** 3
      )
        throw new Error('r2_insufficient_local_space');
      const objectsDir = resolve(home, 'objects');
      if (phase === 'backup')
        mkdirSync(objectsDir, { recursive: false, mode: 0o700 });
      const results: Array<{
        key: string;
        file: string;
        size: number;
        sha256: string;
        etag: string | null;
      }> = [];
      for (const entry of manifest.objects) {
        const file = sha(entry.key);
        const output = resolve(objectsDir, file);
        if (phase === 'backup') {
          const temp = `${output}.part`;
          if (existsSync(output) || existsSync(temp))
            throw new Error('r2_local_file_already_exists');
          const response = await client.send(
            new GetObjectCommand({
              Bucket: bucket,
              Key: entry.key,
              ...(entry.etag ? { IfMatch: entry.etag } : {}),
            }),
          );
          if (
            !response.Body ||
            Number(response.ContentLength) !== entry.size ||
            (entry.etag && response.ETag !== entry.etag)
          )
            throw new Error('r2_changed_before_download');
          try {
            await pipeline(
              Readable.fromWeb(response.Body.transformToWebStream() as never),
              createWriteStream(temp, { flags: 'wx', mode: 0o600 }),
            );
            if (statSync(temp).size !== entry.size)
              throw new Error('r2_incomplete_download');
            renameSync(temp, output);
          } catch (error) {
            rmSync(temp, { force: true });
            throw error;
          }
        }
        if (!existsSync(output) || statSync(output).size !== entry.size)
          throw new Error('r2_backup_missing_or_wrong_size');
        results.push({
          key: entry.key,
          file,
          size: entry.size,
          sha256: sha(readFileSync(output)),
          etag: entry.etag,
        });
      }
      const resultPath = resolve(home, 'backup-manifest-private.json');
      if (phase === 'backup')
        writeFileSync(resultPath, JSON.stringify(results), {
          flag: 'wx',
          mode: 0o600,
        });
      else if (sha(readFileSync(resultPath)) !== sha(JSON.stringify(results)))
        throw new Error('r2_backup_manifest_integrity_failure');
      process.stdout.write(
        JSON.stringify({
          phase,
          objects: results.length,
          bytes: results.reduce((sum, entry) => sum + entry.size, 0),
          backupManifestSha256: sha(readFileSync(resultPath)),
        }) + '\n',
      );
    }
  } finally {
    client.destroy();
  }
}

void main().catch((error: unknown) => {
  const status =
    typeof error === 'object' &&
    error !== null &&
    '$metadata' in error &&
    typeof error.$metadata === 'object' &&
    error.$metadata !== null &&
    'httpStatusCode' in error.$metadata &&
    typeof error.$metadata.httpStatusCode === 'number'
      ? error.$metadata.httpStatusCode
      : null;
  const name =
    error instanceof Error && /^[A-Za-z][A-Za-z0-9]{1,50}$/.test(error.name)
      ? error.name
      : 'unknown';
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^[A-Z_0-9]{2,50}$/.test(error.code)
      ? error.code
      : null;
  process.stderr.write(
    `R2 audit blocked: ${
      error instanceof Error && /^[a-z_]+$/.test(error.message)
        ? error.message
        : 'network_or_provider_error'
    }${
      status ? ` (HTTP ${status})` : ''
    } [${name}${code ? `/${code}` : ''} stage=${stage}]\n`,
  );
  process.exitCode = 1;
});
