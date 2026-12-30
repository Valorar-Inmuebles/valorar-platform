import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';

const apiDirectory = resolve(__dirname, '..');
const developmentEnvPath = resolve(apiDirectory, '.env.development.local');
const baselineEnvPath = resolve(apiDirectory, '.env');

type SupportedCommand =
  | 'check'
  | 'inspect'
  | 'release-geo-readonly'
  | 'geo-catalog-preflight'
  | 'geo-catalog-postflight'
  | 'g2-catalog-initialize'
  | 'g2-readonly-audit'
  | 'g2-com-01-audit'
  | 'g2-com-02-inventory'
  | 'g2-dev-02-inventory'
  | 'g2-schema-diff'
  | 'g2-backup'
  | 'g2-structural-postflight'
  | 'g2-initialization-postflight'
  | 'migrate-deploy'
  | 'migrate-status'
  | 'geo-departments'
  | 'geo-localities-reconcile'
  | 'geo-localities'
  | 'geo-localities-uta'
  | 'geo-uta-audit'
  | 'geo-uta-http'
  | 'geo-neighborhoods-pilot'
  | 'seed'
  | 'api'
  | 'api-compiled'
  | 'reminder-planner'
  | 'reminder-claim'
  | 'reminder-email'
  | 'reminder-whatsapp'
  | 'reminder-reset'
  | 'rental-fixtures';

function readEnvironmentFile(path: string): Record<string, string> {
  return existsSync(path) ? parse(readFileSync(path)) : {};
}

function fail(messages: string[]): never {
  process.stderr.write(
    `Development database preflight ABORTED:\n${messages.map((message) => `- ${message}`).join('\n')}\n`,
  );
  process.exit(1);
}

function resolveCommand(command: string | undefined): SupportedCommand {
  const supported: SupportedCommand[] = [
    'check',
    'inspect',
    'release-geo-readonly',
    'geo-catalog-preflight',
    'geo-catalog-postflight',
    'g2-catalog-initialize',
    'g2-readonly-audit',
    'g2-com-01-audit',
    'g2-com-02-inventory',
    'g2-dev-02-inventory',
    'g2-schema-diff',
    'g2-backup',
    'g2-structural-postflight',
    'g2-initialization-postflight',
    'migrate-deploy',
    'migrate-status',
    'geo-departments',
    'geo-localities-reconcile',
    'geo-localities',
    'geo-localities-uta',
    'geo-uta-audit',
    'geo-uta-http',
    'geo-neighborhoods-pilot',
    'seed',
    'api',
    'api-compiled',
    'reminder-planner',
    'reminder-claim',
    'reminder-email',
    'reminder-whatsapp',
    'reminder-reset',
    'rental-fixtures',
  ];
  if (!command || !supported.includes(command as SupportedCommand)) {
    fail([
      `Expected one command: ${supported.join(', ')}.`,
      'No database process was started.',
    ]);
  }
  return command as SupportedCommand;
}

function runNodeCli(
  moduleId: string,
  args: string[],
  environment: NodeJS.ProcessEnv,
): never {
  const cliPath = require.resolve(moduleId);
  const result = spawnSync(process.execPath, [cliPath, ...args], {
    cwd: apiDirectory,
    env: environment,
    stdio: 'inherit',
  });

  if (result.error) {
    process.stderr.write(
      `Could not start child process: ${result.error.message}\n`,
    );
    process.exit(1);
  }
  process.exit(result.status ?? 1);
}

const command = resolveCommand(process.argv[2]);
if (!existsSync(developmentEnvPath)) {
  fail([
    'apps/api/.env.development.local does not exist.',
    'Copy .env.development.local.example and add the isolated development connection string.',
  ]);
}

const developmentEnvironment = readEnvironmentFile(developmentEnvPath);
const baselineEnvironment = readEnvironmentFile(baselineEnvPath);
const safety = validateDevelopmentDatabaseTarget({
  databaseUrl: developmentEnvironment.DATABASE_URL,
  databaseEnvironment: developmentEnvironment.VALORAR_DATABASE_ENV,
  nodeEnvironment: developmentEnvironment.NODE_ENV,
  baselineDatabaseUrl: baselineEnvironment.DATABASE_URL,
});

if (!safety.ok) {
  fail(safety.errors);
}

process.stdout.write(
  [
    'Development database preflight OK',
    `source=${developmentEnvPath}`,
    `host=${safety.target.host}`,
    `database=${safety.target.database}`,
    `endpoint=${safety.target.endpoint}`,
    'protected_endpoint_check=passed',
  ].join('\n') + '\n',
);

if (command === 'check') {
  process.exit(0);
}

const childEnvironment: NodeJS.ProcessEnv = {
  ...process.env,
  ...developmentEnvironment,
  DATABASE_URL: developmentEnvironment.DATABASE_URL,
  NODE_ENV: 'development',
  VALORAR_DATABASE_ENV: 'development',
};

if (command === 'inspect') {
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'db-development-inspect.ts')],
    childEnvironment,
  );
}
if (command === 'release-geo-readonly') {
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'release-geo-readonly.ts')],
    childEnvironment,
  );
}

if (command === 'geo-catalog-preflight') {
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'geo-catalog-preflight.ts')],
    childEnvironment,
  );
}
if (command === 'geo-catalog-postflight') {
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'geo-catalog-postflight.ts')],
    childEnvironment,
  );
}
if (command === 'g2-catalog-initialize') {
  if (process.argv[3] !== '--confirm-g2-initialize') {
    fail([
      'G2 initialization requires an explicit --confirm-g2-initialize argument.',
    ]);
  }
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'g2-catalog-initialize.ts')],
    childEnvironment,
  );
}
if (command === 'g2-readonly-audit') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'g2-readonly-audit.ts'),
      ...process.argv.slice(3),
    ],
    childEnvironment,
  );
}
if (command === 'g2-com-01-audit') {
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'g2-com-01-audit.ts')],
    childEnvironment,
  );
}
if (command === 'g2-com-02-inventory') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'g2-com-02-inventory.ts'),
      ...process.argv.slice(3),
    ],
    childEnvironment,
  );
}
if (command === 'g2-dev-02-inventory') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'g2-dev-02-inventory.ts'),
      ...process.argv.slice(3),
    ],
    childEnvironment,
  );
}
if (command === 'g2-schema-diff') {
  const baseline = process.argv[3];
  if (!baseline || !existsSync(baseline)) {
    fail(['G2 schema diff requires a local baseline .prisma path.']);
  }
  runNodeCli(
    'prisma/build/index.js',
    [
      'migrate',
      'diff',
      '--from-config-datasource',
      '--to-schema',
      baseline,
      '--script',
    ],
    childEnvironment,
  );
}
if (command === 'g2-backup') {
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'g2-backup.ts')],
    childEnvironment,
  );
}
if (command === 'g2-structural-postflight') {
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'g2-structural-postflight.ts')],
    childEnvironment,
  );
}
if (command === 'g2-initialization-postflight') {
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'g2-initialization-postflight.ts')],
    childEnvironment,
  );
}

if (command === 'migrate-deploy') {
  runNodeCli('prisma/build/index.js', ['migrate', 'deploy'], childEnvironment);
}
if (command === 'migrate-status') {
  runNodeCli('prisma/build/index.js', ['migrate', 'status'], childEnvironment);
}
if (command === 'geo-departments') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'import-georef-departments.ts'),
      ...process.argv.slice(3),
    ],
    {
      ...childEnvironment,
      GEO_BASELINE_DATABASE_URL: baselineEnvironment.DATABASE_URL,
    },
  );
}
if (command === 'geo-localities-reconcile') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'reconcile-georef-localities.ts'),
      ...process.argv.slice(3),
    ],
    {
      ...childEnvironment,
      GEO_BASELINE_DATABASE_URL: baselineEnvironment.DATABASE_URL,
    },
  );
}
if (command === 'geo-localities') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'import-georef-localities.ts'),
      ...process.argv.slice(3),
    ],
    {
      ...childEnvironment,
      GEO_BASELINE_DATABASE_URL: baselineEnvironment.DATABASE_URL,
    },
  );
}
if (command === 'geo-localities-uta') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'import-uta-localities.ts'),
      ...process.argv.slice(3),
    ],
    {
      ...childEnvironment,
      GEO_BASELINE_DATABASE_URL: baselineEnvironment.DATABASE_URL,
    },
  );
}
if (command === 'geo-neighborhoods-pilot') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'import-neighborhoods.ts'),
      ...process.argv.slice(3),
    ],
    {
      ...childEnvironment,
      GEO_BASELINE_DATABASE_URL: baselineEnvironment.DATABASE_URL,
    },
  );
}
if (command === 'geo-uta-audit') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'audit-uta-application.ts'),
      ...process.argv.slice(3),
    ],
    {
      ...childEnvironment,
      GEO_BASELINE_DATABASE_URL: baselineEnvironment.DATABASE_URL,
    },
  );
}
if (command === 'geo-uta-http') {
  runNodeCli(
    'tsx/cli',
    [resolve(apiDirectory, 'scripts', 'smoke-uta-geo-http.ts')],
    {
      ...childEnvironment,
      GEO_BASELINE_DATABASE_URL: baselineEnvironment.DATABASE_URL,
    },
  );
}
if (command === 'seed') {
  runNodeCli('prisma/build/index.js', ['db', 'seed'], childEnvironment);
}
if (command === 'api') {
  runNodeCli('@nestjs/cli/bin/nest.js', ['start', '--watch'], childEnvironment);
}
if (command === 'api-compiled') {
  const writeUatFlag = '--enable-g2-uat-writes';
  const writeUat = process.argv[3] === writeUatFlag;
  if (process.argv.length > 4 || (process.argv[3] && !writeUat)) {
    fail([`api-compiled only accepts the explicit ${writeUatFlag} flag.`]);
  }
  if (
    writeUat &&
    (safety.target.host !== 'ep-super-glade-ac3ywgv7.sa-east-1.aws.neon.tech' ||
      safety.target.endpoint !== 'ep-super-glade-ac3ywgv7' ||
      safety.target.database !== 'neondb')
  ) {
    fail([
      'G2 write UAT is restricted to the original Neon Development endpoint.',
    ]);
  }
  process.stdout.write(
    `G2 UAT HTTP writes: ${writeUat ? 'TEMPORARILY ENABLED for original Neon Development' : 'BLOCKED (read-only)'}\n`,
  );
  runNodeCli(resolve(apiDirectory, 'dist', 'src', 'main.js'), [], {
    ...childEnvironment,
    PORT: '3002',
    VALORAR_CATALOG_UAT_READONLY: writeUat ? 'false' : 'true',
  });
}
if (command === 'rental-fixtures') {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'rental-communications-fixtures.ts'),
      ...process.argv.slice(3),
    ],
    childEnvironment,
  );
}
if (
  command === 'reminder-planner' ||
  command === 'reminder-claim' ||
  command === 'reminder-email' ||
  command === 'reminder-whatsapp' ||
  command === 'reminder-reset'
) {
  runNodeCli(
    'tsx/cli',
    [
      resolve(apiDirectory, 'scripts', 'rental-reminder-development.ts'),
      command === 'reminder-planner'
        ? 'planner'
        : command === 'reminder-claim'
          ? 'claim'
          : command === 'reminder-email'
            ? 'email'
            : command === 'reminder-whatsapp'
              ? 'whatsapp'
              : 'reset',
      ...process.argv.slice(3),
    ],
    childEnvironment,
  );
}

process.exit(0);
