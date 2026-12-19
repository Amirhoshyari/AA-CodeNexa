
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

import { pool } from '../../src/config/database.js';

import projectRequestsRouter from '../../src/modules/project-requests/project-requests.routes.js';
import consultationsRouter from '../../src/modules/consultations/consultations.routes.js';
import contactRouter from '../../src/modules/contact/contact.routes.js';

const originalQuery = pool.query;

const capturedQueries = [];

const app = express();

app.use(express.json());

app.use('/api/v1/project-requests', projectRequestsRouter);
app.use('/api/v1/consultations', consultationsRouter);
app.use('/api/v1/contact', contactRouter);

let server;
let baseUrl;

before(async () => {
  pool.query = async (query, values = []) => {
    capturedQueries.push({
      query,
      values,
    });

    return {
      rows: [{
        id: 100,
        full_name: 'Test User',
        email: 'test@example.com',
      }],
      rowCount: 1,
    };
  };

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

async function sendRequest(path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

test('Project request uses SQL parameters for user-controlled content', async () => {
  capturedQueries.length = 0;

  const payload = "Project'); DROP TABLE users; --";

  const response = await sendRequest('/api/v1/project-requests', {
    full_name: 'Test User',
    email: 'test@example.com',
    phone: '09123456789',
    project_title: payload,
    description: 'This is a test project description.',
  });

  assert.equal(response.status, 201);
  assert.equal(capturedQueries.length, 1);

  const recorded = capturedQueries[0];

  assert.match(recorded.query, /INSERT INTO project_requests/i);
  assert.match(recorded.query, /VALUES \(\$1, LOWER\(\$2\)/i);
  assert.equal(recorded.values[3], payload);

  assert.equal(recorded.query.includes(payload), false);
  assert.deepEqual(recorded.values.slice(4), [
    null,
    'This is a test project description.',
    null,
    null,
    null,
  ]);
});

test('Consultation request uses SQL parameters for message content', async () => {
  capturedQueries.length = 0;

  const payload = "Consultation'); DROP TABLE users; --";

  const response = await sendRequest('/api/v1/consultations', {
    full_name: 'Test User',
    email: 'test@example.com',
    phone: '09123456789',
    subject: 'Security consultation',
    message: payload,
  });

  assert.equal(response.status, 201);
  assert.equal(capturedQueries.length, 1);

  const recorded = capturedQueries[0];

  assert.match(recorded.query, /INSERT INTO consultations/i);
  assert.match(recorded.query, /VALUES \(\$1, LOWER\(\$2\)/i);

  assert.equal(recorded.values[4], payload);
  assert.equal(recorded.query.includes(payload), false);
});

test('Contact message uses SQL parameters for message content', async () => {
  capturedQueries.length = 0;

  const payload = "Contact'); DROP TABLE users; --";

  const response = await sendRequest('/api/v1/contact', {
    full_name: 'Test User',
    email: 'test@example.com',
    subject: 'Security test',
    message: payload,
  });

  assert.equal(response.status, 201);
  assert.equal(capturedQueries.length, 1);

  const recorded = capturedQueries[0];

  assert.match(recorded.query, /INSERT INTO contact_messages/i);
  assert.match(recorded.query, /VALUES \(\$1, LOWER\(\$2\)/i);

  assert.equal(recorded.values[3], payload);
  assert.equal(recorded.query.includes(payload), false);
});

test('Project request rejects SQL injection through service_id', async () => {
  capturedQueries.length = 0;

  const response = await sendRequest('/api/v1/project-requests', {
    full_name: 'Test User',
    email: 'test@example.com',
    phone: '09123456789',
    project_title: 'Test project',
    service_id: '1 OR 1=1',
    description: 'This is a valid project description.',
  });

  assert.equal(response.status, 400);

  // Invalid service_id must be rejected before any database query.
  assert.equal(capturedQueries.length, 0);

  const data = await response.json();

  assert.equal(data.success, false);
});
