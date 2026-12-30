import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client';
import {
  initializeG2Catalog,
  inspectG2Catalog,
} from '../prisma/initialize-g2-catalog';

// Called only by the development target guard in db-development.ts, after a
// separately authorized schema migration. Never run the generic auth/demo seed.
async function main() {
  if (
    process.env.VALORAR_DATABASE_ENV !== 'development' ||
    process.env.NODE_ENV !== 'development'
  ) {
    throw new Error('G2 initializer requires guarded Development environment.');
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    const before = await inspectG2Catalog(prisma);
    if (before.missingSlugs.length || before.categoryDrift.length) {
      throw new Error(
        `G2 initialization blocked: ${before.missingSlugs.length} missing slugs and ${before.categoryDrift.length} category conflicts. Review the saved environment inventory.`,
      );
    }
    const result = await initializeG2Catalog(prisma);
    const after = await inspectG2Catalog(prisma);
    process.stdout.write(
      JSON.stringify({
        result,
        featureCount: after.features.length,
        groupCount: after.groups.length,
        subtypeCount: after.subtypes.length,
        typeCount: after.types.length,
        unmapped: after.unmapped.length,
      }) + '\n',
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
