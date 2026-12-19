
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(currentDir, '../..');
const serverFile = path.join(backendDir, 'src', 'server.js');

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
      // Wait for the server.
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
      CORS_ORIGINS: 'http://localhost:5500',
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

test('Rejects malformed JSON with status 400', async () => {
  const response = await fetch(`${baseUrl}/api/v1/contact`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: '{"full_name":',
  });

  assert.equal(response.status, 400);

  const data = await response.json();

  assert.equal(data.success, false);
  assert.equal(data.message, 'ساختار JSON درخواست معتبر نیست.');
});

test('Rejects request bodies larger than 20KB', async () => {
  const largePayload = JSON.stringify({
    full_name: 'Test User',
    email: 'test@example.com',
    message: 'A'.repeat(25 * 1024),
  });

  const response = await fetch(`${baseUrl}/api/v1/contact`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: largePayload,
  });

  assert.equal(response.status, 413);

  const data = await response.json();

  assert.equal(data.success, false);
  assert.equal(data.message, 'حجم اطلاعات ارسالی بیش از حد مجاز است.');
});

test('Does not expose internal server error details', async () => {
  const response = await fetch(
    `${baseUrl}/api/v1/non-existing-route`,
  );

  assert.equal(response.status, 404);

  const data = await response.json();

  assert.equal(data.success, false);
  assert.equal(data.message, 'مسیر موردنظر پیدا نشد.');

  assert.equal(data.stack, undefined);
  assert.equal(data.error, undefined);
});
