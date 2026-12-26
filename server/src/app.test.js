import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import app, { createApp } from './app.js';

// Helper to start the app on a random free port (port 0) for isolated testing
function startTestServer(expressApp = app) {
  return new Promise((resolve) => {
    const server = expressApp.listen(0, () => {
      resolve(server);
    });
  });
}

function closeTestServer(server) {
  return new Promise((resolve) => {
    server.close(resolve);
  });
}

test('GET /api/health returns 200 and {"status":"ok"}', async () => {
  const server = await startTestServer();

  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/health`);
    const contentType = response.headers.get('content-type') || '';
    const rawText = await response.text();

    assert.equal(response.status, 200);
    assert.ok(contentType.includes('application/json'));
    assert.equal(rawText, '{"status":"ok"}');
  } finally {
    await closeTestServer(server);
  }
});

test('GET /api/does-not-exist returns 404 with JSON error', async () => {
  const server = await startTestServer();

  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/does-not-exist`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.deepEqual(body, { error: 'Not found' });
  } finally {
    await closeTestServer(server);
  }
});

describe('static frontend serving, SPA fallback, and security headers', () => {
  let tempDir;
  let prevDistEnv;
  let server;
  let baseUrl;

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krikbuzz-dist-'));
    fs.mkdirSync(path.join(tempDir, 'assets'), { recursive: true });
    fs.writeFileSync(
      path.join(tempDir, 'index.html'),
      '<!doctype html><html><body>Krikbuzz SPA</body></html>'
    );
    fs.writeFileSync(
      path.join(tempDir, 'assets', 'app.js'),
      'console.log("asset ok");'
    );

    prevDistEnv = process.env.CLIENT_DIST_DIR;
    process.env.CLIENT_DIST_DIR = tempDir;

    const staticApp = createApp();
    server = await startTestServer(staticApp);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (prevDistEnv === undefined) {
      delete process.env.CLIENT_DIST_DIR;
    } else {
      process.env.CLIENT_DIST_DIR = prevDistEnv;
    }
    if (server) {
      await closeTestServer(server);
    }
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('serves index.html on / and /some/page, serves assets, keeps /api/health and /api/* 404, and sets security headers', async () => {
    const rootRes = await fetch(`${baseUrl}/`, {
      headers: { Accept: 'text/html' },
    });
    const rootText = await rootRes.text();
    assert.equal(rootRes.status, 200);
    assert.ok(rootText.includes('Krikbuzz SPA'));

    assert.equal(rootRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(rootRes.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(rootRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(
      rootRes.headers.get('permissions-policy'),
      'camera=(), geolocation=(), microphone=(self)'
    );

    const spaRes = await fetch(`${baseUrl}/some/page`, {
      headers: { Accept: 'text/html' },
    });
    const spaText = await spaRes.text();
    assert.equal(spaRes.status, 200);
    assert.ok(spaText.includes('Krikbuzz SPA'));

    const assetRes = await fetch(`${baseUrl}/assets/app.js`);
    const assetText = await assetRes.text();
    assert.equal(assetRes.status, 200);
    assert.ok(assetText.includes('asset ok'));
    assert.equal(
      assetRes.headers.get('cache-control'),
      'public, max-age=31536000, immutable'
    );

    const nopeRes = await fetch(`${baseUrl}/api/nope`, {
      headers: { Accept: 'text/html' },
    });
    const nopeBody = await nopeRes.json();
    assert.equal(nopeRes.status, 404);
    assert.deepEqual(nopeBody, { error: 'Not found' });

    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthText = await healthRes.text();
    assert.equal(healthRes.status, 200);
    assert.equal(healthText, '{"status":"ok"}');
  });
});
