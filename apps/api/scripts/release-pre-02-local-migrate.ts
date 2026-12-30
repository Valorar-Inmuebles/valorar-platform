/** Execute Prisma only against the disposable PostgreSQL 17 clone. Never Neon. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { Client } from 'pg';

const directory =
  'F:/cursor/valorar-platform-backups/release-pre-02-20261229-local';
const container = 'valorar-release-pre-02-restore';
const volume = 'valorar-release-pre-02-restore-volume';
const port = 55432;
const expectedContainerId =
  '3196bb46331c1c6ffc95886c007672405dd7950a7977995b5c78667a5ff3f471';

async function main() {
  if (process.argv.length !== 2) throw new Error('unexpected_arguments');
  const inspect = spawnSync('docker', ['inspect', container], {
    encoding: 'utf8',
  });
  if (inspect.status !== 0) throw new Error('local_container_unavailable');
  const [metadata] = JSON.parse(inspect.stdout) as Array<{
    Id: string;
    Config: { Image: string };
    State: { Running: boolean };
    HostConfig: { NetworkMode: string; PortBindings: Record<string, unknown> };
    Mounts: Array<{ Type: string; Name?: string }>;
  }>;
  if (
    metadata.Id !== expectedContainerId ||
    !metadata.State.Running ||
    metadata.Config.Image !== 'postgres:17.12' ||
    metadata.HostConfig.NetworkMode !== 'none' ||
    Object.keys(metadata.HostConfig.PortBindings ?? {}).length ||
    !metadata.Mounts.some((m) => m.Type === 'volume' && m.Name === volume)
  ) {
    throw new Error('local_container_identity_mismatch');
  }
  const backup = readFileSync(
    resolve(directory, 'production-neondb-pre02.dump'),
  );
  const manifest = JSON.parse(
    readFileSync(resolve(directory, 'dump-checksum.json'), 'utf8'),
  ) as {
    bytes: number;
    sha256: string;
  };
  if (
    backup.length !== manifest.bytes ||
    createHash('sha256').update(backup).digest('hex') !== manifest.sha256 ||
    !backup.subarray(0, 5).equals(Buffer.from('PGDMP'))
  ) {
    throw new Error('local_backup_checksum_mismatch');
  }
  const live = readFileSync(resolve(directory, 'live-snapshot.jsonl'));
  const restored = readFileSync(resolve(directory, 'restored-snapshot.jsonl'));
  if (!live.equals(restored))
    throw new Error('local_restore_does_not_match_production_snapshot');
  const password = readFileSync(
    resolve(directory, 'local-clone-password'),
    'utf8',
  ).trim();
  if (!/^[a-f0-9]{64}$/.test(password))
    throw new Error('local_password_invalid');
  const proxyChildren = new Set<ChildProcess>();
  const server = createServer((socket) => {
    const child = spawn(
      'docker',
      [
        'exec',
        '-i',
        container,
        'bash',
        '-c',
        'exec 3<>/dev/tcp/127.0.0.1/5432; cat <&0 >&3 & cat <&3 >&1; wait',
      ],
      { stdio: ['pipe', 'pipe', 'ignore'] },
    );
    proxyChildren.add(child);
    socket.pipe(child.stdin);
    child.stdout.pipe(socket);
    socket.on('close', () => child.kill());
    child.on('exit', () => {
      proxyChildren.delete(child);
      socket.destroy();
    });
  });
  try {
    await new Promise<void>((resolveListen, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolveListen);
    });
    const client = new Client({
      host: '127.0.0.1',
      port,
      database: 'release_pre_02',
      user: 'postgres',
      password,
      connectionTimeoutMillis: 10000,
      query_timeout: 15000,
    });
    try {
      await client.connect();
      const {
        rows: [target],
      } = await client.query<{
        database: string;
        user: string;
        version: string;
        project: string | null;
        branch: string | null;
      }>(`SELECT current_database() database, current_user "user",
        current_setting('server_version_num') version,
        current_setting('neon.project_id',true) project,
        current_setting('neon.branch_id',true) branch`);
      if (
        target?.database !== 'release_pre_02' ||
        target.user !== 'postgres' ||
        !target.version.startsWith('17') ||
        target.project ||
        target.branch
      ) {
        throw new Error('local_database_identity_mismatch');
      }
      const {
        rows: [migrations],
      } = await client.query<{ done: string; failed: string }>(`
        SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::text done,
          count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)::text failed
        FROM "_prisma_migrations"`);
      if (migrations.done !== '41' || migrations.failed !== '0')
        throw new Error('local_migration_baseline_mismatch');
    } finally {
      await client.end();
    }
    process.stdout.write(
      'Local disposable target validated: network=none, port=loopback proxy, PostgreSQL=17, migrations=41.\n',
    );
    const url = `postgresql://postgres:${password}@127.0.0.1:${port}/release_pre_02?schema=public`;
    const prisma = spawn(
      process.execPath,
      [
        resolve(
          __dirname,
          '..',
          '..',
          '..',
          'node_modules',
          'prisma',
          'build',
          'index.js',
        ),
        'migrate',
        'deploy',
      ],
      {
        cwd: resolve(__dirname, '..'),
        env: {
          ...process.env,
          DATABASE_URL: url,
          NODE_ENV: 'test',
        },
        stdio: 'inherit',
      },
    );
    const status = await new Promise<number>((resolveExit, reject) => {
      prisma.once('error', reject);
      prisma.once('exit', (code) => resolveExit(code ?? 1));
    });
    if (status !== 0) throw new Error('local_prisma_migration_failed');
    process.stdout.write(
      'Local Prisma migrate deploy completed successfully.\n',
    );
  } finally {
    await new Promise<void>((resolveClose) =>
      server.close(() => resolveClose()),
    );
    for (const child of proxyChildren) child.kill();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(
    `Local migration blocked: ${
      error instanceof Error && /^[a-z_]+$/.test(error.message)
        ? error.message
        : 'unexpected_failure'
    }\n`,
  );
  process.exitCode = 1;
});
