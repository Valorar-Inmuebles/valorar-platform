import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Pool } from 'pg';

// The wrapper checks the original Development URL against the protected baseline.
// A fresh logical backup is kept OUTSIDE the repository and never staged by Git.
if (
  process.env.VALORAR_DATABASE_ENV !== 'development' ||
  process.env.NODE_ENV !== 'development' ||
  !process.env.DATABASE_URL
) {
  throw new Error('G2 backup requires the protected Development wrapper.');
}

const pgBin = 'C:/Program Files/PostgreSQL/18/bin';
const dumpBinary = resolve(pgBin, 'pg_dump.exe');
const restoreBinary = resolve(pgBin, 'pg_restore.exe');
const root = 'F:/cursor/valorar-platform-backups';
if (!existsSync(dumpBinary) || !existsSync(restoreBinary)) {
  throw new Error(
    'Existing pg_dump/pg_restore installation not found; aborting.',
  );
}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const { rows } = await pool.query<{
      project: string;
      branch: string;
      endpoint: string;
      database: string;
      schema: string;
    }>(`
      SELECT current_setting('neon.project_id',true) AS project,
        current_setting('neon.branch_id',true) AS branch,
        current_setting('neon.endpoint_id',true) AS endpoint,
        current_database() AS database, current_schema() AS schema`);
    const identity = rows[0];
    if (
      identity?.project !== 'square-lab-71259415' ||
      identity.branch !== 'br-hidden-mud-ach3itrr' ||
      identity.endpoint !== 'ep-super-glade-ac3ywgv7' ||
      identity.database !== 'neondb' ||
      identity.schema !== 'public'
    ) {
      throw new Error('Backup source identity mismatch; nothing was dumped.');
    }
    const url = new URL(process.env.DATABASE_URL!);
    if (
      url.hostname !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech' ||
      url.hostname.includes('-pooler')
    ) {
      throw new Error('Backup requires the original direct endpoint.');
    }
    const env = {
      ...process.env,
      PGHOST: url.hostname,
      PGPORT: url.port || '5432',
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
      PGDATABASE: 'neondb',
      PGSSLMODE: 'verify-full',
      PGSSLROOTCERT: 'system',
    };
    mkdirSync(root, { recursive: true });
    const folder = mkdtempSync(resolve(root, 'g2-structural-pre-'));
    const dump = resolve(folder, 'neondb.dump');
    const result = spawnSync(
      dumpBinary,
      [
        '--format=custom',
        '--no-owner',
        '--no-acl',
        '--lock-wait-timeout=5000',
        `--file=${dump}`,
      ],
      { env, encoding: 'utf8', timeout: 180000 },
    );
    if (result.status !== 0 || result.error) {
      const detail = (result.stderr ?? result.error?.message ?? 'unknown error')
        .replaceAll(process.env.DATABASE_URL!, '[REDACTED_URL]')
        .replaceAll(decodeURIComponent(url.password), '[REDACTED_PASSWORD]')
        .replace(/password\s*[:=]\s*\S+/gi, 'password=[REDACTED]');
      throw new Error(
        `pg_dump failed (status ${result.status}): ${detail.slice(0, 800)}; no migration is permitted.`,
      );
    }
    const list = spawnSync(restoreBinary, ['--list', dump], {
      encoding: 'utf8',
      timeout: 30000,
    });
    if (
      list.status !== 0 ||
      !list.stdout?.includes('TABLE public Property ') ||
      !list.stdout.includes('TABLE public PropertyFeature ') ||
      !list.stdout.includes('TABLE public _prisma_migrations ')
    ) {
      throw new Error(
        'pg_restore --list failed or essential tables are absent. No migration is permitted.',
      );
    }
    // Parse the entire archive, including compressed table contents, without
    // connecting to any database or creating an auxiliary environment.
    const verify = spawnSync(
      restoreBinary,
      ['--data-only', '--file=NUL', dump],
      {
        encoding: 'utf8',
        timeout: 180000,
      },
    );
    if (verify.status !== 0 || verify.error) {
      throw new Error(
        `pg_restore data verification failed (status ${verify.status}); no migration is permitted.`,
      );
    }
    const bytes = readFileSync(dump);
    if (bytes.length < 1024) throw new Error('Backup file unexpectedly small.');
    const manifest = {
      identity,
      createdAt: new Date().toISOString(),
      file: dump,
      sizeBytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      pgRestoreList: 'passed',
      fullDataExtraction: 'passed',
      restoreToDatabase: 'not run (no new Neon branch authorized)',
    };
    writeFileSync(
      resolve(folder, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
      { flag: 'wx' },
    );
    process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
  } finally {
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
