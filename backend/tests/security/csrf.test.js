
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(currentDir, '../..');
const serverFile = path.join(backendDir, 'src', 'server.js');

const allowedOrigin = 'http://127.0.0.1:5500';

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
      // Wait for server startup.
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
      CORS_ORIGINS: allowedOrigin,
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

test('Rejects logout requests from an untrusted origin', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    headers: {
      Origin: 'https://evil.example',
      'Sec-Fetch-Site': 'cross-site',
    },
  });

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('set-cookie'), null);

  const data = await response.json();

  assert.equal(data.success, false);
});

test('Rejects requests with a null origin', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    headers: {
      Origin: 'null',
      'Sec-Fetch-Site': 'same-origin',
    },
  });

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('Rejects cross-site requests when Origin is missing', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    headers: {
      'Sec-Fetch-Site': 'cross-site',
    },
  });

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('Rejects cross-site Fetch Metadata even with an allowed Origin', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    headers: {
      Origin: allowedOrigin,
      'Sec-Fetch-Site': 'cross-site',
    },
  });

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('Rejects cross-origin HTML form submissions', async () => {
  const response = await fetch(`${baseUrl}/api/v1/contact`, {
    method: 'POST',
    headers: {
      Origin: 'https://evil.example',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'full_name=Test&email=test%40example.com&subject=Test&message=Test+message',
  });

  assert.equal(response.status, 403);
});

test('Allows logout requests from the approved frontend origin', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    headers: {
      Origin: allowedOrigin,
      'Sec-Fetch-Site': 'same-site',
    },
  });

  assert.equal(response.status, 200);

  assert.equal(
    response.headers.get('access-control-allow-origin'),
    allowedOrigin,
  );

  assert.equal(
    response.headers.get('access-control-allow-credentials'),
    'true',
  );

  assert.ok(response.headers.get('set-cookie'));
});

test('Allows requests without Origin from non-browser API clients', async () => {
  const response = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
  });

  assert.equal(response.status, 200);
  assert.ok(response.headers.get('set-cookie'));
});
