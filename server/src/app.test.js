import test from 'node:test';
import assert from 'node:assert/strict';
import app from './app.js';

// Helper to start the app on a random free port (port 0) for isolated testing
function startTestServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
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
