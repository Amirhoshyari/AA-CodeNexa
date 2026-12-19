
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

import healthRouter from '../../src/modules/health/health.routes.js';
import { pool } from '../../src/config/database.js';

const originalQuery = pool.query;

const app = express();
app.use('/api/v1/health', healthRouter);

let server;
let baseUrl;
let queryCount = 0;

before(async () => {
  pool.query = async (query) => {
    queryCount++;

    return {
      rows: [{
        database: 'internal_database',
        user: 'internal_database_user',
        server_time: new Date().toISOString(),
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

test('Health endpoint verifies database connectivity', async () => {
  queryCount = 0;

  const response = await fetch(`${baseUrl}/api/v1/health`);

  assert.equal(response.status, 200);
  assert.equal(queryCount, 1);

  const data = await response.json();

  assert.equal(data.success, true);
  assert.equal(data.database, 'connected');
});

test('Health endpoint does not expose database metadata', async () => {
  const response = await fetch(`${baseUrl}/api/v1/health`);
  const data = await response.json();

  assert.equal('data' in data, false);
  assert.equal('database_name' in data, false);
  assert.equal('user' in data, false);
  assert.equal('server_time' in data, false);

  assert.deepEqual(
    Object.keys(data).sort(),
    ['database', 'message', 'success'],
  );
});
