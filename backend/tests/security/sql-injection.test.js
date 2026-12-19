
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

import adminRouter from '../../src/modules/admin/admin.routes.js';
import portfolioAdminRouter from '../../src/modules/admin/portfolio.admin.routes.js';
import { pool } from '../../src/config/database.js';

const testSecret = 'CodeNexa-SQL-Injection-Test-Secret-Only';

const previousSecret = process.env.JWT_SECRET;
const originalQuery = pool.query;

const app = express();

app.use(express.json());
app.use(cookieParser());

app.use('/api/v1/admin/portfolio', portfolioAdminRouter);
app.use('/api/v1/admin', adminRouter);

const capturedQueries = [];

const adminUser = {
  id: 'sql-test-admin',
  full_name: 'SQL Test Admin',
  email: 'sql-test@example.com',
  role: 'admin',
  is_active: true,
};

let server;
let baseUrl;
let adminToken;

before(async () => {
  process.env.JWT_SECRET = testSecret;

  pool.query = async (query, values) => {
    if (query.includes('FROM users')) {
      return {
        rows: [adminUser],
        rowCount: 1,
      };
    }

    capturedQueries.push({
      query,
      values,
    });

    return {
      rows: [{
        id: 1,
        title_fa: 'Test Record',
      }],
      rowCount: 1,
    };
  };

  adminToken = jwt.sign(
    { role: 'admin' },
    testSecret,
    {
      subject: adminUser.id,
      expiresIn: '1h',
    },
  );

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

async function sendAdminPatch(path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `codenexa_token=${adminToken}`,
    },
    body: JSON.stringify(body),
  });
}

test('Service update uses SQL parameters and ignores unknown fields', async () => {
  capturedQueries.length = 0;

  const maliciousValue = "Safe title', is_active = TRUE --";

  const response = await sendAdminPatch(
    '/api/v1/admin/services/1',
    {
      title_fa: maliciousValue,
      is_active: true,
      "title_fa = 'attacker'": 'unexpected value',
    },
  );

  assert.equal(response.status, 200);
  assert.equal(capturedQueries.length, 1);

  const recorded = capturedQueries[0];

  assert.match(recorded.query, /UPDATE services/i);
  assert.match(recorded.query, /SET title_fa = \$1/i);
  assert.match(recorded.query, /WHERE id = \$2/i);

  assert.doesNotMatch(recorded.query, /is_active\s*=/i);
  assert.doesNotMatch(recorded.query, /attacker/i);
  assert.doesNotMatch(recorded.query, /DROP TABLE/i);

  assert.deepEqual(recorded.values, [
    maliciousValue,
    1,
  ]);
});

test('Portfolio update uses SQL parameters and ignores unknown fields', async () => {
  capturedQueries.length = 0;

  const maliciousValue =
    "Portfolio title'); DROP TABLE users; --";

  const response = await sendAdminPatch(
    '/api/v1/admin/portfolio/1',
    {
      title_fa: maliciousValue,
      is_published: true,
      "slug = 'attacker' --": 'unexpected value',
    },
  );

  assert.equal(response.status, 200);
  assert.equal(capturedQueries.length, 1);

  const recorded = capturedQueries[0];

  assert.match(recorded.query, /UPDATE portfolio_projects/i);
  assert.match(recorded.query, /SET title_fa = \$1/i);
  assert.match(recorded.query, /WHERE id = \$2/i);

  // Update schema must not inject the creation default.
  assert.doesNotMatch(recorded.query, /display_order\s*=/i);

  assert.doesNotMatch(recorded.query, /is_published\s*=/i);
  assert.doesNotMatch(recorded.query, /attacker/i);
  assert.doesNotMatch(recorded.query, /DROP TABLE/i);

  assert.deepEqual(recorded.values, [
    maliciousValue,
    1,
  ]);
});

test('Service update rejects SQL injection through record ID', async () => {
  capturedQueries.length = 0;

  const maliciousId = encodeURIComponent('1 OR 1=1');

  const response = await sendAdminPatch(
    `/api/v1/admin/services/${maliciousId}`,
    {
      title_fa: 'Updated service',
    },
  );

  assert.equal(response.status, 400);
  assert.equal(capturedQueries.length, 0);
});

test('Portfolio update rejects SQL injection through record ID', async () => {
  capturedQueries.length = 0;

  const maliciousId = encodeURIComponent('1 OR 1=1');

  const response = await sendAdminPatch(
    `/api/v1/admin/portfolio/${maliciousId}`,
    {
      title_fa: 'Updated project',
    },
  );

  assert.equal(response.status, 400);
  assert.equal(capturedQueries.length, 0);
});
