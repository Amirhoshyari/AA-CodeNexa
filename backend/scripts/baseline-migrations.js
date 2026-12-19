
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool } from '../src/config/database.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

const migrationDirectory = path.resolve(
  currentDirectory,
  '../../database/migrations',
);

const LOCK_KEY_1 = 20261219;
const LOCK_KEY_2 = 2;

const expectedTables = [
  'admin_activity_logs',
  'consultations',
  'contact_messages',
  'portfolio_projects',
  'project_requests',
  'services',
  'users',
];

const expectedIndexes = [
  'admin_activity_logs_admin_id_idx',
  'admin_activity_logs_pkey',
  'consultations_created_at_idx',
  'consultations_pkey',
  'consultations_status_idx',
  'consultations_user_id_idx',
  'contact_messages_created_at_idx',
  'contact_messages_pkey',
  'portfolio_projects_pkey',
  'portfolio_projects_published_idx',
  'portfolio_projects_slug_key',
  'project_requests_created_at_idx',
  'project_requests_pkey',
  'project_requests_service_id_idx',
  'project_requests_status_idx',
  'project_requests_user_id_idx',
  'services_pkey',
  'services_slug_key',
  'users_email_unique_idx',
  'users_pkey',
];

const expectedForeignKeys = [
  'admin_activity_logs.admin_id->users.id:SET NULL',
  'consultations.user_id->users.id:SET NULL',
  'project_requests.service_id->services.id:SET NULL',
  'project_requests.user_id->users.id:SET NULL',
];

const expectedTriggers = [
  'consultations_updated_at',
  'portfolio_projects_updated_at',
  'project_requests_updated_at',
  'services_updated_at',
  'users_updated_at',
];

const migrations = [
  {
    version: '001',
    filename: '001_initial_schema.sql',
  },
  {
    version: '002',
    filename: '002_add_foreign_key_indexes.sql',
  },
];

function compareSets(label, actual, expected) {
  const actualSorted = [...actual].sort();
  const expectedSorted = [...expected].sort();

  if (
    JSON.stringify(actualSorted) !==
    JSON.stringify(expectedSorted)
  ) {
    throw new Error(
      `${label} verification failed.\n` +
      `Expected: ${JSON.stringify(expectedSorted)}\n` +
      `Actual: ${JSON.stringify(actualSorted)}`,
    );
  }

  console.log(`PASS: ${label} (${actual.length})`);
}

async function getMigrationFiles() {
  const result = [];

  for (const migration of migrations) {
    const filePath = path.join(
      migrationDirectory,
      migration.filename,
    );

    const content = await readFile(filePath);

    const checksum = createHash('sha256')
      .update(content)
      .digest('hex');

    result.push({
      ...migration,
      checksum,
    });
  }

  return result;
}

async function verifyDatabase(client) {
  const tablesResult = await client.query(`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  `);

  compareSets(
    'Database tables',
    tablesResult.rows.map((row) => row.tablename),
    expectedTables,
  );

  const indexesResult = await client.query(`
    SELECT indexname
    FROM pg_indexes
    WHERE schemaname = 'public'
    ORDER BY indexname
  `);

  compareSets(
    'Database indexes',
    indexesResult.rows.map((row) => row.indexname),
    expectedIndexes,
  );

  const foreignKeysResult = await client.query(`
    SELECT
      tc.table_name,
      kcu.column_name,
      ccu.table_name AS foreign_table,
      ccu.column_name AS foreign_column,
      rc.delete_rule
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.constraint_schema = kcu.constraint_schema
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.constraint_schema = tc.constraint_schema
    JOIN information_schema.referential_constraints rc
      ON rc.constraint_name = tc.constraint_name
      AND rc.constraint_schema = tc.constraint_schema
    WHERE
      tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
  `);

  const actualForeignKeys = foreignKeysResult.rows.map((row) => {
    return (
      `${row.table_name}.${row.column_name}` +
      `->${row.foreign_table}.${row.foreign_column}` +
      `:${row.delete_rule}`
    );
  });

  compareSets(
    'Foreign key constraints',
    actualForeignKeys,
    expectedForeignKeys,
  );

  const triggersResult = await client.query(`
    SELECT trigger_name
    FROM information_schema.triggers
    WHERE
      trigger_schema = 'public'
      AND event_object_schema = 'public'
      AND trigger_name NOT LIKE 'RI_ConstraintTrigger%'
    ORDER BY trigger_name
  `);

  compareSets(
    'Updated_at triggers',
    triggersResult.rows.map((row) => row.trigger_name),
    expectedTriggers,
  );
}

async function runBaseline() {
  let client;

  try {
    console.log('Preparing migration baseline...');

    const migrationFiles = await getMigrationFiles();

    client = await pool.connect();

    await client.query('BEGIN');

    await client.query(
      'SELECT pg_advisory_xact_lock($1, $2)',
      [LOCK_KEY_1, LOCK_KEY_2],
    );

    const existingTable = await client.query(`
      SELECT to_regclass('public.schema_migrations') AS table_name
    `);

    if (existingTable.rows[0].table_name !== null) {
      throw new Error(
        'schema_migrations already exists. ' +
        'Baseline has been stopped to prevent overwriting history.',
      );
    }

    await verifyDatabase(client);

    await client.query(`
      CREATE TABLE public.schema_migrations (
        version VARCHAR(20) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        checksum CHAR(64) NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    for (const migration of migrationFiles) {
      await client.query(
        `
          INSERT INTO public.schema_migrations (
            version,
            name,
            checksum
          )
          VALUES ($1, $2, $3)
        `,
        [
          migration.version,
          migration.filename,
          migration.checksum,
        ],
      );

      console.log(
        `BASELINED: ${migration.version} - ${migration.filename}`,
      );
    }

    await client.query('COMMIT');

    console.log('');
    console.log('Migration baseline completed successfully.');
    console.log('Existing migrations were not executed.');
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }

    console.error('');
    console.error('Migration baseline failed:');
    console.error(error.message);

    process.exitCode = 1;
  } finally {
    if (client) {
      client.release();
    }

    await pool.end();
  }
}

await runBaseline();
