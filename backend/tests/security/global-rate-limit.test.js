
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
      const response = await fetch(`${baseUrl}/api/v1/not-existing`);

      if (response.status === 404) return;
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

test('Global API rate limiter blocks requests after 100 requests', async () => {
  let lastResponse;

  // One request was already sent by waitForServer.
  // These 100 requests should make the final request the 101st.
  for (let i = 0; i < 100; i++) {
    lastResponse = await fetch(`${baseUrl}/api/v1/not-existing`);
  }

  assert.equal(lastResponse.status, 429);

  const data = await lastResponse.json();

  assert.equal(data.success, false);
  assert.equal(
    data.message,
    'تعداد درخواست‌ها بیش از حد مجاز است.',
  );
});
