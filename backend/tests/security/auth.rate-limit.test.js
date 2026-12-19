
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';

import authRouter from '../../src/modules/auth/auth.routes.js';
import { pool } from '../../src/config/database.js';

const originalQuery = pool.query;

const app = express();

app.use(express.json());
app.use(cookieParser());
app.use('/api/v1/auth', authRouter);

const server = app.listen(0);

await new Promise((resolve) => {
  server.once('listening', resolve);
});

const baseUrl = `http://127.0.0.1:${server.address().port}`;

after(async () => {
  pool.query = originalQuery;

  await new Promise((resolve) => {
    server.close(resolve);
  });
});

test('Login rate limiter blocks requests after five failed attempts', async () => {
  pool.query = async () => ({
    rows: [{
      id: '9001',
      full_name: 'Test User',
      email: 'test@example.com',
      password_hash: '$2b$12$invalidhashforratelimittest',
      role: 'customer',
      is_active: true,
    }],
  });

  let lastResponse;

  for (let i = 0; i < 6; i++) {
    lastResponse = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'test@example.com',
        password: 'WrongPassword123',
      }),
    });
  }

  assert.equal(lastResponse.status, 429);

  const data = await lastResponse.json();

  assert.equal(data.success, false);
  assert.match(data.message, /تلاش‌های ورود/);
});

test('Registration rate limiter blocks requests after five attempts', async () => {
  let lastResponse;

  for (let i = 0; i < 6; i++) {
    lastResponse = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        full_name: 'Test User',
        email: 'invalid-email',
        password: '12345678',
      }),
    });
  }

  assert.equal(lastResponse.status, 429);

  const data = await lastResponse.json();

  assert.equal(data.success, false);
  assert.match(data.message, /ثبت‌نام/);
});
