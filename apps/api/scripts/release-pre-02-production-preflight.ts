/** RELEASE-PRE-02: identity and effective privileges only; never log connection details. */
import { readFileSync, writeFileSync } from 'node:fs';
import type { TLSSocket } from 'node:tls';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { Client } from 'pg';

const path = 'F:/cursor/valorar-private/production-audit.env';
const expectedHost = 'ep-mute-sun-ac6nva0v.sa-east-1.aws.neon.tech';
const knownPooledHost = 'ep-mute-sun-ac6nva0v-pooler.sa-east-1.aws.neon.tech';

async function main() {
  const raw = parse(readFileSync(path));
  const connection = raw.PRODUCTION_AUDIT_DATABASE_URL;
  if (!connection) throw new Error('audit_connection_missing');
  const url = new URL(connection);
  if (
    (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') ||
    ![expectedHost, knownPooledHost].includes(url.hostname) ||
    url.pathname !== '/neondb' ||
    decodeURIComponent(url.username) !== 'valorar_release_audit'
  )
    throw new Error('audit_destination_mismatch');

  const client = new Client({
    // The supplied credential may use PgBouncer. Use the same credential on
    // the independently confirmed direct endpoint for audit and pg_dump.
    host: expectedHost,
    port: url.port ? Number(url.port) : 5432,
    database: 'neondb',
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: { rejectUnauthorized: true, servername: expectedHost },
    connectionTimeoutMillis: 10000,
    query_timeout: 15000,
    statement_timeout: 15000,
    application_name: 'valorar_release_pre_02_readonly_preflight',
  });
  try {
    await client.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const {
      rows: [identity],
    } = await client.query<{
      project: string;
      branch: string;
      endpoint: string;
      database: string;
      schema: string;
      user: string;
      session_user: string;
      readonly: string;
      version: string;
      tls: boolean;
      protocol: string;
    }>(`
      SELECT current_setting('neon.project_id', true) project,
        current_setting('neon.branch_id', true) branch,
        current_setting('neon.endpoint_id', true) endpoint,
        current_database() database, current_schema() schema,
        current_user "user", session_user "session_user",
        current_setting('transaction_read_only') readonly,
        current_setting('server_version_num') version,
        s.ssl tls, s.version protocol
      FROM pg_stat_ssl s WHERE s.pid = pg_backend_pid()`);
    const transport = client.connection.stream as TLSSocket;
    const checks = {
      project: identity?.project === 'square-lab-71259415',
      branch: identity?.branch === 'br-rapid-bread-acsu0836',
      endpoint: identity?.endpoint === 'ep-mute-sun-ac6nva0v',
      database: identity?.database === 'neondb',
      schema: identity?.schema === 'public',
      user: identity?.user === 'valorar_release_audit',
      sessionUser: identity?.session_user === identity?.user,
      readonly: identity?.readonly === 'on',
      tls: transport.encrypted === true && transport.authorized === true,
      tls13: transport.getProtocol?.() === 'TLSv1.3',
      postgres17: identity?.version?.startsWith('17') === true,
    };
    if (Object.values(checks).some((value) => !value)) {
      process.stdout.write(JSON.stringify({ identityChecks: checks }) + '\n');
      throw new Error('audit_live_identity_or_tls_mismatch');
    }

    // Query only catalogs after validating the live target. No application data is read.
    const {
      rows: [role],
    } = await client.query<{
      superuser: boolean;
      createdb: boolean;
      createrole: boolean;
      replication: boolean;
      bypassrls: boolean;
      login: boolean;
      publicSchemaCreate: boolean;
      databaseCreate: boolean;
    }>(`SELECT r.rolsuper superuser, r.rolcreatedb createdb,
      r.rolcreaterole createrole, r.rolreplication replication,
      r.rolbypassrls bypassrls, r.rolcanlogin login,
      has_schema_privilege(current_user, 'public', 'CREATE') "publicSchemaCreate",
      has_database_privilege(current_user, current_database(), 'CREATE') "databaseCreate"
      FROM pg_roles r WHERE r.rolname = current_user`);
    const {
      rows: [privileges],
    } = await client.query<{
      objects: string;
      notReadable: string;
      writable: string;
      owned: string;
      inheritedOwner: string;
      rls: string;
      writableSequences: string;
      unreadableSequences: string;
    }>(`
      SELECT count(*)::text objects,
        count(*) FILTER (WHERE c.relkind IN ('r','p','v','m','f')
          AND NOT has_table_privilege(current_user, c.oid, 'SELECT'))::text "notReadable",
        count(*) FILTER (WHERE c.relkind IN ('r','p','v','m','f') AND
          (has_table_privilege(current_user, c.oid, 'INSERT') OR
           has_table_privilege(current_user, c.oid, 'UPDATE') OR
           has_table_privilege(current_user, c.oid, 'DELETE') OR
           has_table_privilege(current_user, c.oid, 'TRUNCATE') OR
           has_table_privilege(current_user, c.oid, 'TRIGGER') OR
           has_table_privilege(current_user, c.oid, 'REFERENCES')))::text writable,
        count(*) FILTER (WHERE c.relowner = (SELECT oid FROM pg_roles WHERE rolname=current_user))::text owned,
        count(*) FILTER (WHERE pg_has_role(current_user, c.relowner, 'MEMBER'))::text "inheritedOwner",
        count(*) FILTER (WHERE c.relrowsecurity OR c.relforcerowsecurity)::text rls,
        count(*) FILTER (WHERE c.relkind='S' AND
          (has_sequence_privilege(current_user, c.oid, 'UPDATE') OR
           has_sequence_privilege(current_user, c.oid, 'USAGE')))::text "writableSequences",
        count(*) FILTER (WHERE c.relkind='S' AND
          NOT has_sequence_privilege(current_user, c.oid, 'SELECT'))::text "unreadableSequences"
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f','S')`);
    const { rows: memberships } = await client.query<{
      role: string;
      superuser: boolean;
      createdb: boolean;
      createrole: boolean;
      replication: boolean;
      bypassrls: boolean;
    }>(`SELECT r.rolname role, r.rolsuper superuser,
      r.rolcreatedb createdb, r.rolcreaterole createrole,
      r.rolreplication replication, r.rolbypassrls bypassrls
      FROM pg_roles r WHERE r.rolname<>current_user
        AND pg_has_role(current_user, r.oid, 'MEMBER')`);
    const {
      rows: [dangerousFunctions],
    } = await client.query<{ accessible: string }>(`
      SELECT count(*)::text accessible FROM pg_proc p
      JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE p.prosecdef AND n.nspname NOT IN ('pg_catalog','information_schema')
        AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp%'
        AND has_schema_privilege(current_user, n.oid, 'USAGE')
        AND has_function_privilege(current_user, p.oid, 'EXECUTE')`);
    const {
      rows: [grants],
    } = await client.query<{
      directRead: string;
      publicRead: string;
      directWrite: string;
      publicWrite: string;
      schemaPublicCreate: boolean;
    }>(`WITH acl AS (
        SELECT x.grantee, x.privilege_type FROM pg_class c
        JOIN pg_namespace n ON n.oid=c.relnamespace
        CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,
          acldefault((CASE WHEN c.relkind='S' THEN 'S' ELSE 'r' END)::"char", c.relowner))) x
        WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f','S')
      ) SELECT count(*) FILTER (WHERE grantee=(SELECT oid FROM pg_roles WHERE rolname=current_user)
          AND privilege_type IN ('SELECT'))::text "directRead",
        count(*) FILTER (WHERE grantee=0 AND privilege_type='SELECT')::text "publicRead",
        count(*) FILTER (WHERE grantee=(SELECT oid FROM pg_roles WHERE rolname=current_user)
          AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES','USAGE'))::text "directWrite",
        count(*) FILTER (WHERE grantee=0
          AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES','USAGE'))::text "publicWrite",
        EXISTS(SELECT 1 FROM pg_namespace n
          CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl, acldefault('n',n.nspowner))) x
          WHERE n.nspname='public' AND x.grantee=0 AND x.privilege_type='CREATE')
          "schemaPublicCreate" FROM acl`);
    const forbiddenMembership = memberships.some(
      (r) =>
        r.superuser ||
        r.createdb ||
        r.createrole ||
        r.replication ||
        r.bypassrls ||
        /^(pg_write_all_data|pg_execute_server_program|pg_read_server_files|pg_write_server_files|pg_signal_backend|pg_checkpoint|pg_maintain|neondb_owner)$/.test(
          r.role,
        ),
    );
    const passed =
      !!role &&
      role.login &&
      !role.superuser &&
      !role.createdb &&
      !role.createrole &&
      !role.replication &&
      !role.bypassrls &&
      !role.publicSchemaCreate &&
      !role.databaseCreate &&
      !forbiddenMembership &&
      Object.entries(privileges).every(
        ([key, value]) => key === 'objects' || value === '0',
      ) &&
      dangerousFunctions?.accessible === '0' &&
      grants?.directWrite === '0' &&
      grants.publicWrite === '0' &&
      !grants.schemaPublicCreate;
    process.stdout.write(
      JSON.stringify(
        {
          identity: {
            project: identity.project,
            branch: identity.branch,
            endpoint: identity.endpoint,
            database: identity.database,
            schema: identity.schema,
            user: identity.user,
            readonly: identity.readonly,
            serverMajor: 17,
            clientTlsVerified: checks.tls,
            clientProtocol: transport.getProtocol(),
            serverPgStatSsl: identity.tls,
            sourceCredentialPooled: url.hostname === knownPooledHost,
            connectedDirect: true,
          },
          role: {
            login: role?.login,
            administrative:
              !!role &&
              (role.superuser ||
                role.createdb ||
                role.createrole ||
                role.replication ||
                role.bypassrls),
            schemaCreate: role?.publicSchemaCreate,
            databaseCreate: role?.databaseCreate,
            memberships: memberships.length,
            forbiddenMembership,
          },
          privileges,
          grants,
          accessibleSecurityDefiner: dangerousFunctions?.accessible,
          result: passed ? 'PASS' : 'BLOCKED',
        },
        null,
        2,
      ) + '\n',
    );
    if (!passed) throw new Error('audit_role_or_read_coverage_insufficient');
    if (process.argv[2] === '--drift') {
      const original = readFileSync(
        'F:/cursor/valorar-platform-backups/release-pre-02-20261229-local/live-snapshot.jsonl',
        'utf8',
      )
        .split('\n')
        .filter(Boolean)
        .map(
          (line) =>
            JSON.parse(line) as {
              kind: string;
              table?: string;
              count?: number;
              digest?: string;
            },
        );
      const tables = [
        'Property',
        'PropertyListing',
        'PropertyPrice',
        'PropertyImage',
        'Development',
        'DevelopmentImage',
        'DevelopmentTypology',
        'RentalContract',
        'StorageUploadIntent',
        '_prisma_migrations',
      ];
      const results: Record<string, { count: number; unchanged: boolean }> = {};
      for (const name of tables) {
        const {
          rows: [row],
        } = await client.query<{ count: string; digest: string }>(
          `SELECT count(*)::text count, encode(sha256(convert_to(
          coalesce(string_agg(to_jsonb(t)::text, E'\\n' ORDER BY to_jsonb(t)::text),''),
          'UTF8')),'hex') digest FROM public."${name}" t`,
        );
        const prior = original.find(
          (entry) => entry.kind === 'table' && entry.table === name,
        );
        results[name] = {
          count: Number(row.count),
          unchanged:
            prior?.count === Number(row.count) && prior?.digest === row.digest,
        };
      }
      process.stdout.write(
        JSON.stringify({
          driftComparedAt: new Date().toISOString(),
          tables: results,
          allUnchanged: Object.values(results).every((r) => r.unchanged),
        }) + '\n',
      );
    }
    if (process.argv[2] === '--inventory') {
      const migrationRoot = resolve(__dirname, '..', 'prisma', 'migrations');
      const local = readdirSync(migrationRoot, { withFileTypes: true })
        .filter(
          (item) =>
            item.isDirectory() &&
            existsSync(resolve(migrationRoot, item.name, 'migration.sql')),
        )
        .map((item) => item.name)
        .sort();
      const { rows: migrations } = await client.query<{
        migration_name: string;
        checksum: string;
        finished: boolean;
        rolled_back: boolean;
      }>(`SELECT migration_name, checksum, finished_at IS NOT NULL finished,
        rolled_back_at IS NOT NULL rolled_back FROM "_prisma_migrations" ORDER BY migration_name`);
      const applied = new Set(
        migrations
          .filter((m) => m.finished && !m.rolled_back)
          .map((m) => m.migration_name),
      );
      const checksumVariants = migrations.map((m) => {
        const file = resolve(migrationRoot, m.migration_name, 'migration.sql');
        if (!existsSync(file))
          return { name: m.migration_name, match: 'missing' };
        const sql = readFileSync(file, 'utf8');
        const hash = (text: string) =>
          createHash('sha256').update(text).digest('hex');
        const lf = sql.replace(/\r\n/g, '\n');
        const crlf = lf.replace(/\n/g, '\r\n');
        return {
          name: m.migration_name,
          match:
            hash(sql) === m.checksum
              ? 'checkout'
              : hash(lf) === m.checksum
                ? 'LF'
                : hash(crlf) === m.checksum
                  ? 'CRLF'
                  : 'MISMATCH',
        };
      });
      const { rows: tableNames } = await client.query<{ relname: string }>(`
        SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname`);
      const counts: Record<string, number> = {};
      for (const { relname } of tableNames) {
        if (!/^[A-Za-z_][A-Za-z_0-9]*$/.test(relname))
          throw new Error('audit_unexpected_table_name');
        const {
          rows: [row],
        } = await client.query<{ count: string }>(
          `SELECT count(*)::text count FROM public."${relname}"`,
        );
        counts[relname] = Number(row.count);
      }
      const {
        rows: [anomalies],
      } = await client.query<{ duplicates: string; tenantMismatch: string }>(`
        SELECT (SELECT count(*) FROM (SELECT "listingId", currency FROM "PropertyPrice"
          GROUP BY 1,2 HAVING count(*)>1) x)::text duplicates,
          (SELECT count(*) FROM "PropertyListing" l JOIN "Property" p ON p.id=l."propertyId"
          WHERE l."tenantId"<>p."tenantId")::text "tenantMismatch"`);
      process.stdout.write(
        JSON.stringify(
          {
            inventory: {
              localMigrations: local.length,
              applied: [...applied].sort(),
              pending: local.filter((name) => !applied.has(name)),
              unknown: [...applied].filter((name) => !local.includes(name)),
              incomplete: migrations
                .filter((m) => !m.finished && !m.rolled_back)
                .map((m) => m.migration_name),
              rolledBack: migrations
                .filter((m) => m.rolled_back)
                .map((m) => m.migration_name),
              checksumVariants: checksumVariants.reduce<Record<string, number>>(
                (summary, row) => {
                  summary[row.match] = (summary[row.match] ?? 0) + 1;
                  return summary;
                },
                {},
              ),
              checksumMismatches: checksumVariants.filter(
                (row) => row.match === 'MISMATCH' || row.match === 'missing',
              ),
              counts,
              anomalies,
            },
          },
          null,
          2,
        ) + '\n',
      );
    }
    if (process.argv[2] === '--snapshot') {
      const outputRoot =
        'F:/cursor/valorar-platform-backups/release-pre-02-20261229-local';
      const { rows: tables } = await client.query<{
        relname: string;
        hasId: boolean;
      }>(`
        SELECT c.relname,
          EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=c.oid AND
            a.attname='id' AND NOT a.attisdropped) "hasId"
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname`);
      const queries: string[] = [];
      for (const table of tables) {
        if (!/^[A-Za-z_][A-Za-z_0-9]*$/.test(table.relname))
          throw new Error('audit_unexpected_table_name');
        const name = table.relname;
        queries.push(`SELECT jsonb_build_object('kind','table','table','${name}',
          'count',count(*),'digest',encode(sha256(convert_to(
          coalesce(string_agg(to_jsonb(t)::text, E'\\n' ORDER BY to_jsonb(t)::text),''),
          'UTF8')),'hex'))::text result FROM public."${name}" t`);
        if (table.hasId)
          queries.push(`SELECT jsonb_build_object('kind','row','table','${name}',
          'id',t.id::text,'tenantId',to_jsonb(t)->>'tenantId',
          'digest',encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex'))::text result
          FROM public."${name}" t ORDER BY t.id`);
      }
      const coverProperty = `EXISTS(SELECT 1 FROM "PropertyImage" i WHERE i."propertyId"=p.id
        AND i."tenantId"=p."tenantId" AND i."isCover")`;
      const primary = `EXISTS(SELECT 1 FROM "PropertyPrice" pr WHERE pr."listingId"=l.id
        AND pr."tenantId"=l."tenantId" AND pr."isPrimary")`;
      const visibleListing = `(p."isActive" AND ${coverProperty} AND
        (l.status IN ('RESERVED','CLOSED') OR (l.status='ACTIVE' AND ${primary})))`;
      queries.push(`SELECT jsonb_build_object('kind','listing_visibility','id',l.id,
        'tenantId',l."tenantId",'propertyId',l."propertyId",'status',l.status::text,
        'active',p."isActive",'cover',${coverProperty},'primaryPrice',${primary},
        'visible',${visibleListing})::text result FROM "PropertyListing" l
        JOIN "Property" p ON p.id=l."propertyId" AND p."tenantId"=l."tenantId"
        ORDER BY l."tenantId",l.id`);
      queries.push(`SELECT jsonb_build_object('kind','property_visibility','id',p.id,
        'tenantId',p."tenantId",'active',p."isActive",'cover',${coverProperty},
        'visible',p."isActive" AND ${coverProperty} AND EXISTS (
          SELECT 1 FROM "PropertyListing" l WHERE l."propertyId"=p.id
          AND l."tenantId"=p."tenantId" AND
          (l.status IN ('RESERVED','CLOSED') OR (l.status='ACTIVE' AND ${primary}))))::text result
        FROM "Property" p ORDER BY p."tenantId",p.id`);
      const coverDevelopment = `EXISTS(SELECT 1 FROM "DevelopmentImage" i
        WHERE i."developmentId"=d.id AND i."tenantId"=d."tenantId" AND i."isCover")`;
      queries.push(`SELECT jsonb_build_object('kind','development_visibility','id',d.id,
        'tenantId',d."tenantId",'active',d."isActive",'status',d.status::text,
        'cover',${coverDevelopment},
        'visible',d."isActive" AND d.title<>'' AND d."shortDescription"<>''
          AND d.description<>'' AND ${coverDevelopment})::text result
        FROM "Development" d ORDER BY d."tenantId",d.id`);
      // Store only IDs and cryptographic row fingerprints in a restricted folder,
      // never raw personal records in the terminal, report or repository.
      const records: string[] = [];
      for (const sql of queries) {
        const { rows } = await client.query<{ result: string }>(sql);
        records.push(...rows.map((row) => row.result));
      }
      const data = records.join('\n') + '\n';
      writeFileSync(resolve(outputRoot, 'live-snapshot.jsonl'), data, {
        flag: 'wx',
        mode: 0o600,
      });
      writeFileSync(
        resolve(outputRoot, 'snapshot-readonly.sql'),
        queries.join(';\n') + ';\n',
        { flag: 'wx', mode: 0o600 },
      );
      const entries = records.map(
        (row) => JSON.parse(row) as { kind: string; visible?: boolean },
      );
      const summary = Object.fromEntries(
        [...new Set(entries.map((row) => row.kind))].map((kind) => [
          kind,
          {
            count: entries.filter((row) => row.kind === kind).length,
            ...(kind.includes('visibility')
              ? {
                  visible: entries.filter(
                    (row) => row.kind === kind && row.visible,
                  ).length,
                  hidden: entries.filter(
                    (row) => row.kind === kind && !row.visible,
                  ).length,
                }
              : {}),
          },
        ]),
      );
      process.stdout.write(
        JSON.stringify(
          {
            snapshot: {
              records: records.length,
              sha256: createHash('sha256').update(data).digest('hex'),
              summary,
            },
          },
          null,
          2,
        ) + '\n',
      );
    }
    await client.query('ROLLBACK');
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
    await client.end().catch(() => undefined);
  }
}

void main().catch((error: unknown) => {
  // pg can attach a connection string to its errors. Only report a fixed code.
  process.stderr.write(
    `Production preflight blocked: ${
      error instanceof Error && error.message.startsWith('audit_')
        ? error.message
        : typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            typeof error.code === 'string' &&
            /^[A-Z0-9]{5}$/.test(error.code)
          ? `postgres_${error.code}`
          : 'connection_or_catalog_error'
    }\n`,
  );
  process.exitCode = 1;
});
