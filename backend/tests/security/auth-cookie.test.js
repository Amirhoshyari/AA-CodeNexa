
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import bcrypt from 'bcryptjs';

const previousNodeEnv = process.env.NODE_ENV;
const previousCorsOrigins = process.env.CORS_ORIGINS;
const previousDbSsl = process.env.DB_SSL;

// Configure an isolated valid production environment.
process.env.NODE_ENV = 'production';
process.env.CORS_ORIGINS = 'https://codenexa-cookie-test.example';
process.env.DB_SSL = 'true';

let authRouter;
let pool;

try {
  ({ default: authRouter } = await import(
    '../../src/modules/auth/auth.routes.js'
  ));

  ({ pool } = await import('../../src/config/database.js'));
} finally {
  if (previousNodeEnv === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = previousNodeEnv;
  }

  if (previousCorsOrigins === undefined) {
    delete process.env.CORS_ORIGINS;
  } else {
    process.env.CORS_ORIGINS = previousCorsOrigins;
  }

  if (previousDbSsl === undefined) {
    delete process.env.DB_SSL;
  } else {
    process.env.DB_SSL = previousDbSsl;
  }
}

const originalQuery = pool.query;

const app = express();

app.use(express.json());
app.use('/api/v1/auth', authRouter);

let server;
let baseUrl;
let passwordHash;

const testPassword = 'CookieTest123!';

const testUser = {
  id: 'cookie-security-test-user',
  full_name: 'Cookie Test',
  email: 'cookie-test@example.com',
  role: 'customer',
  is_active: true,
};

before(async () => {
  passwordHash = await bcrypt.hash(testPassword, 4);

  pool.query = async () => ({
    rows: [
      {
        ...testUser,
        password_hash: passwordHash,
      },
    ],
    rowCount: 1,
  });

  server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  pool.query = originalQuery;

  if (server) {
    await new Promise((resolve) => {
      server.close(resolve);
    });
  }
});

test('Login sets secure authentication cookie in production', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: testUser.email,
      password: testPassword,
    }),
  });

  assert.equal(response.status, 200);

  const cookie = response.headers.get('set-cookie');

  assert.ok(cookie);
  assert.match(cookie, /^codenexa_token=/i);

  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Path=\//i);
  assert.match(cookie, /Max-Age=604800/i);

  const token = cookie.split(';')[0].slice('codenexa_token='.length);

  assert.ok(token);

  const parts = token.split('.');

  assert.equal(parts.length, 3);

  const payload = JSON.parse(
    Buffer.from(parts[1], 'base64url').toString('utf8'),
  );

  assert.equal(payload.sub, testUser.id);
  assert.equal(payload.exp - payload.iat, 7 * 24 * 60 * 60);
});

test('Logout clears cookie with matching security attributes', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
  });

  assert.equal(response.status, 200);

  const cookie = response.headers.get('set-cookie');

  assert.ok(cookie);
  assert.match(cookie, /codenexa_token=;/i);

  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Path=\//i);

  const expires = cookie.match(/Expires=([^;]+)/i);

  assert.ok(expires);
  assert.equal(new Date(expires[1]).getTime(), 0);
});
