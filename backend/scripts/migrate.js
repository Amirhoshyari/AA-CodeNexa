
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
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

function calculateChecksum(content) {
  return createHash('sha256')
    .update(content)
    .digest('hex');
}

function removeTransactionWrappers(sql) {
  let result = sql.replace(
    /^\s*(?:--[^\n]*\n\s*)*BEGIN\s*;\s*/i,
    '',
  );

  result = result.replace(
    /\s*COMMIT\s*;\s*$/,
    '',
  );

  return result;
}

async function discoverMigrations() {
  const entries = await readdir(migrationDirectory, {
    withFileTypes: true,
  });

  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => name.endsWith('.sql'))
    .sort();

  const migrations = [];

  for (const filename of files) {
    const match = filename.match(
      /^(\d{3,})_[a-zA-Z0-9_-]+\.sql$/,
    );

    if (!match) {
      throw new Error(
        `Invalid migration filename: ${filename}`,
      );
    }

    const version = match[1];
    const filePath = path.join(migrationDirectory, filename);
    const content = await readFile(filePath, 'utf8');

    migrations.push({
      version,
      filename,
      content,
      checksum: calculateChecksum(content),
    });
  }

  migrations.sort((a, b) => {
    return BigInt(a.version) < BigInt(b.version) ? -1 : 1;
  });

  for (let index = 1; index < migrations.length; index += 1) {
    if (
      migrations[index - 1].version ===
      migrations[index].version
    ) {
      throw new Error(
        `Duplicate migration version: ${migrations[index].version}`,
      );
    }
  }

  return migrations;
}

async function getAppliedMigrations(client) {
  const tableResult = await client.query(`
    SELECT to_regclass('public.schema_migrations') AS table_name
  `);

  if (tableResult.rows[0].table_name === null) {
    throw new Error(
      'schema_migrations does not exist. Run the baseline first.',
    );
  }

  const result = await client.query(`
    SELECT version, name, checksum
    FROM public.schema_migrations
    ORDER BY version
  `);

  return result.rows;
}

function verifyAppliedMigrations(migrations, applied) {
  const availableVersions = new Set(
    migrations.map((migration) => migration.version),
  );

  const appliedVersions = new Set();

  for (const record of applied) {
    if (appliedVersions.has(record.version)) {
      throw new Error(
        `Duplicate applied migration: ${record.version}`,
      );
    }

    appliedVersions.add(record.version);

    const migration = migrations.find(
      (item) => item.version === record.version,
    );

    if (!migration) {
      throw new Error(
        `Applied migration file is missing: ${record.version}`,
      );
    }

    if (migration.filename !== record.name) {
      throw new Error(
        `Migration filename mismatch: ${record.version}`,
      );
    }

    if (migration.checksum !== record.checksum.trim()) {
      throw new Error(
        `Migration checksum mismatch: ${record.version}`,
      );
    }
  }

  for (const version of appliedVersions) {
    if (!availableVersions.has(version)) {
      throw new Error(
        `Unknown applied migration: ${version}`,
      );
    }
  }
}

async function executeMigration(client, migration) {
  const sql = removeTransactionWrappers(migration.content);

  if (!sql.trim()) {
    throw new Error(
      `Migration is empty: ${migration.filename}`,
    );
  }

  await client.query('BEGIN');

  try {
    await client.query(sql);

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

    await client.query('COMMIT');

    console.log(
      `APPLIED: ${migration.version} - ${migration.filename}`,
    );
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function runMigrations() {
  let client;
  let lockAcquired = false;

  try {
    console.log('Starting CodeNexa migrations...');

    const migrations = await discoverMigrations();

    if (migrations.length === 0) {
      throw new Error('No migration files were found.');
    }

    client = await pool.connect();

    await client.query(
      'SELECT pg_advisory_lock($1, $2)',
      [LOCK_KEY_1, LOCK_KEY_2],
    );

    lockAcquired = true;

    const applied = await getAppliedMigrations(client);

    verifyAppliedMigrations(migrations, applied);

    const appliedVersions = new Set(
      applied.map((item) => item.version),
    );

    const pending = migrations.filter(
      (migration) => !appliedVersions.has(migration.version),
    );

    console.log(`Found ${migrations.length} migration files.`);
    console.log(`Already applied: ${applied.length}`);
    console.log(`Pending: ${pending.length}`);

    if (pending.length === 0) {
      console.log('Database is already up to date.');
      return;
    }

    for (const migration of pending) {
      await executeMigration(client, migration);
    }

    console.log('');
    console.log('All migrations completed successfully.');
  } catch (error) {
    console.error('');
    console.error('Migration execution failed:');
    console.error(error.message);

    process.exitCode = 1;
  } finally {
    if (client && lockAcquired) {
      await client.query(
        'SELECT pg_advisory_unlock($1, $2)',
        [LOCK_KEY_1, LOCK_KEY_2],
      ).catch((error) => {
        console.error(
          'Failed to release migration lock:',
          error.message,
        );

        process.exitCode = 1;
      });
    }

    if (client) {
      client.release();
    }

    await pool.end();
  }
}

await runMigrations();

