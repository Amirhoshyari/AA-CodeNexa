
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const configPath = pathToFileURL(
  path.resolve(process.cwd(), 'src/config/env.js'),
).href;

const baseEnvironment = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  WINDIR: process.env.WINDIR,

  NODE_ENV: 'development',
  DB_HOST: '127.0.0.1',
  DB_PORT: '5432',
  DB_NAME: 'codenexa_test',
  DB_USER: 'codenexa_app',
  DB_PASSWORD: 'test-only-password',
  JWT_SECRET: 'a'.repeat(128),
};

function runConfig(overrides = {}, removedKeys = []) {
  const childEnvironment = {
    ...baseEnvironment,
    ...overrides,
  };

  for (const key of removedKeys) {
    delete childEnvironment[key];
  }

  const script = `
    import { env } from ${JSON.stringify(configPath)};
    process.stdout.write(JSON.stringify({
      NODE_ENV: env.NODE_ENV,
      PORT: env.PORT,
      DB_SSL: env.DB_SSL,
      CORS_ORIGINS: env.CORS_ORIGINS
    }));
  `;

  return spawnSync(
    process.execPath,
    ['--input-type=module', '-e', script],
    {
      cwd: os.tmpdir(),
      env: childEnvironment,
      encoding: 'utf8',
      timeout: 10000,
    },
  );
}

test('Accepts valid development environment configuration', () => {
  const result = runConfig();

  assert.equal(result.status, 0, result.stderr);

  const config = JSON.parse(result.stdout);

  assert.equal(config.NODE_ENV, 'development');
  assert.equal(config.PORT, 3000);
  assert.equal(config.DB_SSL, false);

  assert.deepEqual(config.CORS_ORIGINS, [
    'http://127.0.0.1:5500',
    'http://localhost:5500',
  ]);
});

test('Rejects missing database password', () => {
  const result = runConfig({}, ['DB_PASSWORD']);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /DB_PASSWORD/);
});

test('Rejects JWT secrets shorter than 32 characters', () => {
  const result = runConfig({
    JWT_SECRET: 'short-secret',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /JWT_SECRET/);
});

test('Rejects invalid port numbers', () => {
  const result = runConfig({
    PORT: '70000',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /PORT/);
});

test('Requires CORS_ORIGINS in production', () => {
  const result = runConfig({
    NODE_ENV: 'production',
    DB_SSL: 'true',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /CORS_ORIGINS/);
});

test('Rejects insecure HTTP origins in production', () => {
  const result = runConfig({
    NODE_ENV: 'production',
    DB_SSL: 'true',
    CORS_ORIGINS: 'http://example.com',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /HTTPS/);
});

test('Accepts valid HTTPS origins and database TLS in production', () => {
  const result = runConfig({
    NODE_ENV: 'production',
    DB_SSL: 'true',
    CORS_ORIGINS: 'https://example.com',
  });

  assert.equal(result.status, 0, result.stderr);

  const config = JSON.parse(result.stdout);

  assert.equal(config.NODE_ENV, 'production');
  assert.equal(config.DB_SSL, true);

  assert.deepEqual(config.CORS_ORIGINS, [
    'https://example.com',
  ]);
});

test('Rejects production configuration without database TLS', () => {
  const result = runConfig({
    NODE_ENV: 'production',
    DB_SSL: 'false',
    CORS_ORIGINS: 'https://example.com',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /DB_SSL/);
});

test('Rejects invalid DB_SSL values', () => {
  const result = runConfig({
    DB_SSL: 'sometimes',
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /DB_SSL/);
});
