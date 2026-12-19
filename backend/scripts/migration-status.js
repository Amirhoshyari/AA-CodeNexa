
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

function checksum(content) {
  return createHash('sha256')
    .update(content)
    .digest('hex');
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
      throw new Error(`Invalid migration filename: ${filename}`);
    }

    const content = await readFile(
      path.join(migrationDirectory, filename),
    );

    migrations.push({
      version: match[1],
      filename,
      checksum: checksum(content),
    });
  }

  migrations.sort((a, b) => {
    const first = BigInt(a.version);
    const second = BigInt(b.version);

    return first < second ? -1 : first > second ? 1 : 0;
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

async function runStatus() {
  try {
    const tableResult = await pool.query(`
      SELECT to_regclass('public.schema_migrations') AS table_name
    `);

    if (tableResult.rows[0].table_name === null) {
      throw new Error(
        'schema_migrations table does not exist.',
      );
    }

    const migrations = await discoverMigrations();

    const result = await pool.query(`
      SELECT version, name, checksum, applied_at
      FROM public.schema_migrations
      ORDER BY version
    `);

    const appliedMap = new Map(
      result.rows.map((row) => [row.version, row]),
    );

    let failed = false;

    console.log('');
    console.log('CodeNexa Migration Status');
    console.log('='.repeat(90));

    for (const migration of migrations) {
      const applied = appliedMap.get(migration.version);

      if (!applied) {
        console.log(
          `[PENDING] ${migration.version} - ${migration.filename}`,
        );

        continue;
      }

      if (applied.name !== migration.filename) {
        console.log(
          `[ERROR] ${migration.version} - filename mismatch`,
        );

        failed = true;
        continue;
      }

      if (applied.checksum.trim() !== migration.checksum) {
        console.log(
          `[ERROR] ${migration.version} - checksum mismatch`,
        );

        failed = true;
        continue;
      }

      console.log(
        `[APPLIED] ${migration.version} - ${migration.filename}`,
      );

      console.log(
        `         Applied at: ${applied.applied_at.toISOString()}`,
      );
    }

    for (const applied of result.rows) {
      if (
        !migrations.some(
          (migration) => migration.version === applied.version,
        )
      ) {
        console.log(
          `[ERROR] Missing migration file: ${applied.version} - ${applied.name}`,
        );

        failed = true;
      }
    }

    const pendingCount = migrations.filter(
      (migration) => !appliedMap.has(migration.version),
    ).length;

    console.log('='.repeat(90));
    console.log(`Total: ${migrations.length}`);
    console.log(`Applied: ${result.rows.length}`);
    console.log(`Pending: ${pendingCount}`);
    console.log(`Integrity: ${failed ? 'FAILED' : 'OK'}`);

    if (failed) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error('Migration status failed:');
    console.error(error.message);

    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

await runStatus();

