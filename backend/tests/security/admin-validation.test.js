
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

import { pool } from '../../src/config/database.js';

import adminRouter from '../../src/modules/admin/admin.routes.js';
import portfolioAdminRouter from '../../src/modules/admin/portfolio.admin.routes.js';

const testSecret = 'CodeNexa-Admin-Validation-Test-Secret';

const previousSecret = process.env.JWT_SECRET;
const originalQuery = pool.query;

const app = express();

app.use(express.json());
app.use(cookieParser());

app.use('/api/v1/admin/portfolio', portfolioAdminRouter);
app.use('/api/v1/admin', adminRouter);

const adminUser = {
  id: 'validation-admin',
  full_name: 'Validation Test Admin',
  email: 'validation-admin@example.com',
  role: 'admin',
  is_active: true,
};

const capturedQueries = [];

let server;
let baseUrl;
let adminToken;

before(async () => {
  process.env.JWT_SECRET = testSecret;

  pool.query = async (query, values = []) => {
    const normalizedQuery = String(query)
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    // Authenticate requests using a mocked user record.
    if (
      normalizedQuery.includes('from users') &&
      normalizedQuery.includes('where id = $1')
    ) {
      return {
        rows: [adminUser],
        rowCount: 1,
      };
    }

    // Track business queries separately.
    capturedQueries.push({
      query,
      values,
    });

    return {
      rows: [],
      rowCount: 0,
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

async function sendAdminRequest(method, path, body) {
  const options = {
    method,
    headers: {
      Cookie: `codenexa_token=${adminToken}`,
    },
  };

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  return fetch(`${baseUrl}${path}`, options);
}

async function assertRejectedWithoutBusinessQuery(
  method,
  path,
  body,
) {
  capturedQueries.length = 0;

  const response = await sendAdminRequest(method, path, body);

  assert.equal(response.status, 400);

  const data = await response.json();

  assert.equal(data.success, false);

  // Authentication uses the mock query, but the invalid
  // request must never reach a business database query.
  assert.equal(capturedQueries.length, 0);

  return data;
}

test('Rejects invalid project request pagination', async () => {
  await assertRejectedWithoutBusinessQuery(
    'GET',
    '/api/v1/admin/project-requests?page=0',
  );
});

test('Rejects consultation pagination above the maximum limit', async () => {
  await assertRejectedWithoutBusinessQuery(
    'GET',
    '/api/v1/admin/consultations?limit=101',
  );
});

test('Rejects unsupported project request statuses', async () => {
  await assertRejectedWithoutBusinessQuery(
    'PATCH',
    '/api/v1/admin/project-requests/1/status',
    {
      status: 'suspended',
    },
  );
});

test('Rejects unsupported consultation statuses', async () => {
  await assertRejectedWithoutBusinessQuery(
    'PATCH',
    '/api/v1/admin/consultations/1/status',
    {
      status: 'rejected',
    },
  );
});

test('Rejects invalid contact message identifiers', async () => {
  await assertRejectedWithoutBusinessQuery(
    'PATCH',
    '/api/v1/admin/contacts/not-a-number/read',
    {},
  );
});

test('Rejects service creation with invalid slug', async () => {
  await assertRejectedWithoutBusinessQuery(
    'POST',
    '/api/v1/admin/services',
    {
      title_fa: 'خدمت آزمایشی',
      title_en: 'Test Service',
      slug: 'Invalid Service Slug!',
      description_fa: 'توضیحات آزمایشی',
      description_en: 'Test description',
      display_order: 0,
    },
  );
});

test('Rejects empty service updates', async () => {
  await assertRejectedWithoutBusinessQuery(
    'PATCH',
    '/api/v1/admin/services/1',
    {},
  );
});

test('Rejects invalid service identifiers', async () => {
  await assertRejectedWithoutBusinessQuery(
    'PATCH',
    '/api/v1/admin/services/not-a-number',
    {
      title_fa: 'خدمت جدید',
    },
  );
});

test('Rejects portfolio creation with invalid slug', async () => {
  await assertRejectedWithoutBusinessQuery(
    'POST',
    '/api/v1/admin/portfolio',
    {
      title_fa: 'نمونه‌کار آزمایشی',
      title_en: 'Test Project',
      slug: 'Invalid Project Slug!',
      display_order: 0,
    },
  );
});

test('Rejects empty portfolio updates', async () => {
  await assertRejectedWithoutBusinessQuery(
    'PATCH',
    '/api/v1/admin/portfolio/1',
    {},
  );
});

test('Rejects non-boolean portfolio publishing values', async () => {
  await assertRejectedWithoutBusinessQuery(
    'PATCH',
    '/api/v1/admin/portfolio/1/publish',
    {
      is_published: 'true',
    },
  );
});
