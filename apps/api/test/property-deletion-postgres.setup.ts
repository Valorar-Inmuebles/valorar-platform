import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { validateDevelopmentDatabaseTarget } from '../src/common/safety/development-database-safety';

// Ignore inherited database/storage/provider credentials. No app bootstrap or R2.
const env = parse(
  readFileSync(resolve(__dirname, '../.env.development.local')),
);
const safety = validateDevelopmentDatabaseTarget({
  databaseUrl: env.DATABASE_URL,
  databaseEnvironment: env.VALORAR_DATABASE_ENV,
  nodeEnvironment: env.NODE_ENV,
});
if (!safety.ok) throw new Error(safety.errors.join('\n'));
if (
  safety.target.endpoint !== 'ep-super-glade-ac3ywgv7' ||
  safety.target.database !== 'neondb'
) {
  throw new Error(
    'E1 tests require the explicitly authorized development endpoint/database.',
  );
}
const databaseUrl = new URL(env.DATABASE_URL);
databaseUrl.searchParams.set('sslmode', 'verify-full');
process.env.DATABASE_URL = databaseUrl.toString();
process.env.NODE_ENV = 'development';
process.env.VALORAR_DATABASE_ENV = 'development';
process.env.JWT_SECRET = `e1-tests-${process.pid}-ephemeral-secret-only`;
process.env.CORS_ORIGIN = 'http://localhost:3001';
// Test modules never start the application Web scheduler; suites explicitly
// inject simulated transports and process only their own fixture destinations.
process.env.PROPERTY_WEB_WORKER_ENABLED = 'false';
