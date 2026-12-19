
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

import { pool } from '../../src/config/database.js';
import {
  authenticateToken,
  requireRole,
} from '../../src/middleware/auth.middleware.js';

process.env.JWT_SECRET ||= 'codenexa-test-secret-at-least-32-characters-long';

const SECRET = process.env.JWT_SECRET;
const originalQuery = pool.query;

const app = express();
app.use(cookieParser());

app.get('/protected', authenticateToken, (req, res) => {
  res.json({ success: true, user: req.user });
});

app.get('/admin', authenticateToken, requireRole('admin'), (req, res) => {
  res.json({ success: true });
});

const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));

const baseUrl = `http://127.0.0.1:${server.address().port}`;

function createToken(payload, secret = SECRET, options = {}) {
  return jwt.sign(payload, secret, options);
}

async function request(path, token) {
  return fetch(`${baseUrl}${path}`, {
    headers: token ? { Cookie: `codenexa_token=${token}` } : {},
  });
}

after(async () => {
  pool.query = originalQuery;
  await new Promise((resolve) => server.close(resolve));
});

test('Rejects requests without authentication cookie', async () => {
  const response = await request('/protected');

  assert.equal(response.status, 401);
});

test('Rejects invalid JWT tokens', async () => {
  const response = await request('/protected', 'invalid.token.value');

  assert.equal(response.status, 401);
});

test('Rejects expired JWT tokens', async () => {
  const token = createToken(
    { sub: 'test-user' },
    SECRET,
    { expiresIn: -1 },
  );

  const response = await request('/protected', token);

  assert.equal(response.status, 401);
});

test('Rejects tokens signed with another secret', async () => {
  const token = createToken(
    { sub: 'test-user' },
    'another-secret',
  );

  const response = await request('/protected', token);

  assert.equal(response.status, 401);
});

test('Rejects inactive user accounts', async () => {
  pool.query = async () => ({
    rows: [{
      id: 'test-user',
      full_name: 'Test User',
      email: 'test@example.com',
      role: 'customer',
      is_active: false,
    }],
  });

  const token = createToken({ sub: 'test-user' });
  const response = await request('/protected', token);

  assert.equal(response.status, 401);

  const cookie = response.headers.get('set-cookie');
  assert.ok(cookie);
  assert.match(cookie, /codenexa_token=/);
});

test('Uses database role instead of JWT role for authorization', async () => {
  pool.query = async () => ({
    rows: [{
      id: 'test-user',
      full_name: 'Test User',
      email: 'test@example.com',
      role: 'customer',
      is_active: true,
    }],
  });

  const token = createToken({
    sub: 'test-user',
    role: 'admin',
  });

  const response = await request('/admin', token);

  assert.equal(response.status, 403);
});

test('Allows active admin users even if JWT role is outdated', async () => {
  pool.query = async () => ({
    rows: [{
      id: 'admin-user',
      full_name: 'Admin User',
      email: 'admin@example.com',
      role: 'admin',
      is_active: true,
    }],
  });

  const token = createToken({
    sub: 'admin-user',
    role: 'customer',
  });

  const response = await request('/admin', token);

  assert.equal(response.status, 200);
});
