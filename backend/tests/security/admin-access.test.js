
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

import adminRouter from '../../src/modules/admin/admin.routes.js';
import portfolioAdminRouter from '../../src/modules/admin/portfolio.admin.routes.js';
import { pool } from '../../src/config/database.js';

const testSecret =
  'CodeNexa-test-only-secret-for-admin-access-checks';

const previousSecret = process.env.JWT_SECRET;
const originalQuery = pool.query;

const app = express();

app.use(express.json());
app.use(cookieParser());

app.use('/api/v1/admin/portfolio', portfolioAdminRouter);
app.use('/api/v1/admin', adminRouter);

let server;
let baseUrl;

const protectedRoutes = [
  { method: 'GET', path: '/api/v1/admin/dashboard' },
  { method: 'GET', path: '/api/v1/admin/project-requests' },
  { method: 'PATCH', path: '/api/v1/admin/project-requests/test-id/status' },
  { method: 'GET', path: '/api/v1/admin/consultations' },
  { method: 'PATCH', path: '/api/v1/admin/consultations/test-id/status' },
  { method: 'GET', path: '/api/v1/admin/contacts' },
  { method: 'PATCH', path: '/api/v1/admin/contacts/test-id/read' },
  { method: 'GET', path: '/api/v1/admin/services' },
  { method: 'POST', path: '/api/v1/admin/services' },
  { method: 'PATCH', path: '/api/v1/admin/services/test-id' },
  { method: 'PATCH', path: '/api/v1/admin/services/test-id/status' },
  { method: 'GET', path: '/api/v1/admin/portfolio' },
  { method: 'POST', path: '/api/v1/admin/portfolio' },
  { method: 'PATCH', path: '/api/v1/admin/portfolio/test-id' },
  { method: 'PATCH', path: '/api/v1/admin/portfolio/test-id/publish' },
];

before(async () => {
  process.env.JWT_SECRET = testSecret;

  server = app.listen(0);

  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  pool.query = originalQuery;

  if (previousSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = previousSecret;
  }

  if (server) {
    await new Promise((resolve) => {
      server.close(resolve);
    });
  }
});

test('All administrative routes reject requests without authentication', async () => {
  for (const route of protectedRoutes) {
    const response = await fetch(`${baseUrl}${route.path}`, {
      method: route.method,
      headers: {
        'Content-Type': 'application/json',
      },
      ...(
        route.method === 'POST' || route.method === 'PATCH'
          ? { body: JSON.stringify({}) }
          : {}
      ),
    });

    assert.equal(
      response.status,
      401,
      `${route.method} ${route.path} must reject unauthenticated requests`,
    );

    const data = await response.json();

    assert.equal(data.success, false);
  }
});

test('Regular users cannot access administrative routers', async () => {
  pool.query = async () => ({
    rows: [{
      id: 'customer-test-id',
      full_name: 'Test Customer',
      email: 'customer@example.com',
      role: 'customer',
      is_active: true,
    }],
    rowCount: 1,
  });

  // This token deliberately claims admin role.
  // The database role must override the token role.
  const token = jwt.sign(
    { role: 'admin' },
    testSecret,
    {
      subject: 'customer-test-id',
      expiresIn: '1h',
    },
  );

  const routes = [
    {
      method: 'POST',
      path: '/api/v1/admin/services',
    },
    {
      method: 'POST',
      path: '/api/v1/admin/portfolio',
    },
  ];

  for (const route of routes) {
    const response = await fetch(`${baseUrl}${route.path}`, {
      method: route.method,
      headers: {
        'Content-Type': 'application/json',
        Cookie: `codenexa_token=${token}`,
      },
      body: JSON.stringify({}),
    });

    assert.equal(
      response.status,
      403,
      `${route.method} ${route.path} must reject regular users`,
    );

    const data = await response.json();

    assert.equal(data.success, false);
  }
});
