
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(currentDir, '../..');
const serverFile = path.join(backendDir, 'src', 'server.js');

const allowedOrigins = [
  'http://localhost:5500',
  'http://127.0.0.1:5500',
];

let serverProcess;
let baseUrl;

async function getAvailablePort() {
  return new Promise((resolve, reject) => {
    const temporaryServer = net.createServer();

    temporaryServer.once('error', reject);

    temporaryServer.listen(0, '127.0.0.1', () => {
      const port = temporaryServer.address().port;

      temporaryServer.close((error) => {
        if (error) return reject(error);
        resolve(port);
      });
    });
  });
}

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (serverProcess.exitCode !== null) {
      throw new Error('Test server exited unexpectedly.');
    }

    try {
      const response = await fetch(`${baseUrl}/api/v1/health`);

      if (response.status) return;
    } catch {
      // Server is not ready yet.
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error('Test server did not become ready.');
}

before(async () => {
  const port = await getAvailablePort();

  baseUrl = `http://127.0.0.1:${port}`;

  serverProcess = spawn(process.execPath, [serverFile], {
    cwd: backendDir,
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'test',
      CORS_ORIGINS: allowedOrigins.join(','),
    },
    stdio: 'ignore',
  });

  await waitForServer();
});

after(async () => {
  if (!serverProcess || serverProcess.exitCode !== null) return;

  serverProcess.kill();

  await new Promise((resolve) => {
    serverProcess.once('exit', resolve);
  });
});

test('Allows requests from localhost frontend origin', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-existing`, {
    headers: {
      Origin: 'http://localhost:5500',
    },
  });

  assert.equal(
    response.headers.get('access-control-allow-origin'),
    'http://localhost:5500',
  );

  assert.equal(
    response.headers.get('access-control-allow-credentials'),
    'true',
  );
});

test('Allows requests from 127.0.0.1 frontend origin', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-existing`, {
    headers: {
      Origin: 'http://127.0.0.1:5500',
    },
  });

  assert.equal(
    response.headers.get('access-control-allow-origin'),
    'http://127.0.0.1:5500',
  );
});

test('Does not allow requests from an untrusted origin', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-existing`, {
    headers: {
      Origin: 'https://evil.example',
    },
  });

  assert.equal(
    response.headers.get('access-control-allow-origin'),
    null,
  );
});

test('Allows valid CORS preflight requests', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:5500',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  });

  assert.equal(response.status, 204);

  assert.equal(
    response.headers.get('access-control-allow-origin'),
    'http://localhost:5500',
  );

  assert.equal(
    response.headers.get('access-control-allow-credentials'),
    'true',
  );

  assert.match(
    response.headers.get('access-control-allow-methods') || '',
    /POST/,
  );
});

test('Does not expose the X-Powered-By header', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-existing`);

  assert.equal(response.headers.get('x-powered-by'), null);
});

test('Includes X-Content-Type-Options nosniff', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-existing`);

  assert.equal(
    response.headers.get('x-content-type-options'),
    'nosniff',
  );
});

test('Includes X-Frame-Options protection', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-existing`);

  assert.ok(
    ['DENY', 'SAMEORIGIN'].includes(
      response.headers.get('x-frame-options'),
    ),
  );
});

test('Includes a Content-Security-Policy header', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-existing`);

  assert.ok(
    response.headers.get('content-security-policy'),
    'Content-Security-Policy header should exist.',
  );
});

test('Does not enable HSTS outside production', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-existing`);

  assert.equal(
    response.headers.get('strict-transport-security'),
    null,
  );
});

test('Does not expose Express or runtime identification headers', async () => {
  const response = await fetch(`${baseUrl}/api/v1/not-existing`);

  assert.equal(response.headers.get('x-powered-by'), null);
  assert.equal(response.headers.get('server'), null);
});
