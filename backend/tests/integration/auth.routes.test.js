
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';

import { pool } from '../../src/config/database.js';
import authRouter from '../../src/modules/auth/auth.routes.js';

process.env.JWT_SECRET ||= 'codenexa-test-secret-at-least-32-characters-long';

const app = express();

app.use(express.json());
app.use(cookieParser());
app.use('/api/v1/auth', authRouter);

let server;
let baseUrl;
let passwordHash;

const originalQuery = pool.query;

const testUser = {
  id: '9001',
  full_name: 'Test User',
  email: 'test@example.com',
  role: 'customer',
  is_active: true,
};

before(async () => {
  passwordHash = await bcrypt.hash('TestPassword123', 4);

  server = app.listen(0);

  await new Promise((resolve) => {
    server.once('listening', resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  pool.query = originalQuery;

  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  await pool.end();
});

async function request(path, options = {}) {
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
}

function mockDatabase(handler) {
  pool.query = handler;
}

function mockAuthenticatedDatabase() {
  mockDatabase(async (sql) => {
    if (sql.includes('password_hash')) {
      return {
        rows: [{
          ...testUser,
          password_hash: passwordHash,
        }],
      };
    }

    return {
      rows: [{
        id: testUser.id,
        full_name: testUser.full_name,
        email: testUser.email,
        role: testUser.role,
        is_active: true,
      }],
    };
  });
}

test('Authentication API integration tests', async (t) => {
  await t.test('Register rejects invalid information', async () => {
    let queryCalled = false;

    mockDatabase(async () => {
      queryCalled = true;
      return { rows: [] };
    });

    const response = await request('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'A',
        email: 'invalid-email',
        password: '123',
      }),
    });

    const data = await response.json();

    assert.equal(response.status, 400);
    assert.equal(data.success, false);
    assert.equal(queryCalled, false);
  });

  await t.test('Register creates a user successfully', async () => {
    let receivedValues;

    mockDatabase(async (sql, values) => {
      receivedValues = values;

      return {
        rows: [{
          id: testUser.id,
          full_name: testUser.full_name,
          email: testUser.email,
          role: testUser.role,
          created_at: new Date(),
        }],
      };
    });

    const response = await request('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: testUser.full_name,
        email: testUser.email,
        password: 'TestPassword123',
      }),
    });

    const data = await response.json();

    assert.equal(response.status, 201);
    assert.equal(data.success, true);
    assert.equal(data.data.user.email, testUser.email);
    assert.ok(response.headers.get('set-cookie'));
    assert.notEqual(receivedValues[2], 'TestPassword123');

    assert.equal(
      await bcrypt.compare('TestPassword123', receivedValues[2]),
      true,
    );
  });

  await t.test('Register rejects duplicate email', async () => {
    mockDatabase(async () => {
      const error = new Error('Duplicate email');
      error.code = '23505';
      throw error;
    });

    const response = await request('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: testUser.full_name,
        email: testUser.email,
        password: 'TestPassword123',
      }),
    });

    assert.equal(response.status, 409);
  });

  await t.test('Login succeeds with correct credentials', async () => {
    mockAuthenticatedDatabase();

    const response = await request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: testUser.email,
        password: 'TestPassword123',
      }),
    });

    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.success, true);
    assert.equal(data.data.user.email, testUser.email);
    assert.ok(response.headers.get('set-cookie'));
    assert.equal('password_hash' in data.data.user, false);
  });

  await t.test('Login rejects incorrect password', async () => {
    mockAuthenticatedDatabase();

    const response = await request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: testUser.email,
        password: 'WrongPassword123',
      }),
    });

    assert.equal(response.status, 401);
  });

  await t.test('Current user rejects missing cookie', async () => {
    const response = await request('/api/v1/auth/me');

    assert.equal(response.status, 401);
  });

  await t.test('Current user returns authenticated user', async () => {
    mockAuthenticatedDatabase();

    const loginResponse = await request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: testUser.email,
        password: 'TestPassword123',
      }),
    });

    assert.equal(loginResponse.status, 200);

    const cookie = loginResponse.headers
      .get('set-cookie')
      ?.split(';')[0];

    assert.ok(cookie);

    const response = await request('/api/v1/auth/me', {
      headers: { Cookie: cookie },
    });

    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.data.user.email, testUser.email);
  });

  await t.test('Logout clears authentication cookie', async () => {
    const response = await request('/api/v1/auth/logout', {
      method: 'POST',
    });

    const data = await response.json();
    const cookie = response.headers.get('set-cookie');

    assert.equal(response.status, 200);
    assert.equal(data.success, true);
    assert.ok(cookie);
    assert.match(cookie, /codenexa_token=;/);

    const expires = cookie.match(/Expires=([^;]+)/i);

    assert.ok(expires);
    assert.equal(new Date(expires[1]).getTime(), 0);
  });
});
