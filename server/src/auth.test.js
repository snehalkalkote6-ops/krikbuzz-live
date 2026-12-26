import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import app from './app.js';
import { hashPassword } from './auth/passwords.js';
import { signToken } from './auth/tokens.js';
import { getJwtSecret } from './config.js';
import { prisma } from './db/prisma.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/auth.js';
import { createSlidingWindowLimiter } from './services/slidingWindowLimiter.js';

function startTestServer(expressApp) {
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

function makeTestEmail() {
  return `test-${randomUUID()}@example.com`;
}

describe('Auth API and role enforcement', () => {
  const createdEmails = [];
  let server;
  let baseUrl;

  before(async () => {
    server = await startTestServer(app);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (server) {
      await closeTestServer(server);
    }
    if (createdEmails.length > 0) {
      await prisma.user.deleteMany({
        where: { email: { in: createdEmails } },
      });
    }
    await prisma.$disconnect();
  });

  test('signup succeeds with 201, FAN role, JWT token, and no passwordHash', async () => {
    const email = makeTestEmail();
    createdEmails.push(email);

    const response = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'strong-password-123',
        name: 'Test Fan',
      }),
    });

    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(typeof body.token, 'string');
    assert.ok(body.token.length > 0);
    assert.equal(body.user.email, email);
    assert.equal(body.user.name, 'Test Fan');
    assert.equal(body.user.role, 'FAN');
    assert.equal('passwordHash' in body.user, false);
  });

  test('signup ignores role:"ADMIN" in body and always creates a FAN', async () => {
    const email = makeTestEmail();
    createdEmails.push(email);

    const response = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'strong-password-123',
        name: 'Attempted Admin',
        role: 'ADMIN',
      }),
    });

    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.user.role, 'FAN');
  });

  test('duplicate signup email returns 409', async () => {
    const email = makeTestEmail();
    createdEmails.push(email);

    const first = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'strong-password-123',
        name: 'First User',
      }),
    });
    assert.equal(first.status, 201);

    const second = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.toUpperCase(),
        password: 'another-password-123',
        name: 'Second User',
      }),
    });
    const secondBody = await second.json();

    assert.equal(second.status, 409);
    assert.equal(secondBody.error, 'Email already registered');
  });

  test('invalid signup input returns 400 validation error', async () => {
    const invalidPayloads = [
      { email: 'not-an-email', password: 'strong-password-123', name: 'Fan' },
      { email: makeTestEmail(), password: 'short', name: 'Fan' },
      { email: makeTestEmail(), password: 'strong-password-123', name: '   ' },
    ];

    for (const payload of invalidPayloads) {
      const response = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json();

      assert.equal(response.status, 400);
      assert.equal(body.error, 'Validation failed');
      assert.ok(Array.isArray(body.details));
      assert.ok(body.details.length > 0);
    }
  });

  test('login succeeds with valid credentials and returns identical 401 for wrong password or unknown email', async () => {
    const email = makeTestEmail();
    const password = 'valid-password-123';
    createdEmails.push(email);

    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        name: 'Login Tester',
      }),
    });
    assert.equal(signupRes.status, 201);

    const successRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const successBody = await successRes.json();

    assert.equal(successRes.status, 200);
    assert.equal(typeof successBody.token, 'string');
    assert.equal(successBody.user.email, email);
    assert.equal('passwordHash' in successBody.user, false);

    const wrongPasswordRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'wrong-password-123' }),
    });
    const wrongPasswordBody = await wrongPasswordRes.json();

    const unknownEmailRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: makeTestEmail(),
        password: 'wrong-password-123',
      }),
    });
    const unknownEmailBody = await unknownEmailRes.json();

    assert.equal(wrongPasswordRes.status, 401);
    assert.equal(unknownEmailRes.status, 401);
    assert.equal(wrongPasswordBody.error, unknownEmailBody.error);
  });

  test('GET /api/auth/me enforces authentication and rejects missing, malformed, wrong-secret, and expired tokens', async () => {
    const email = makeTestEmail();
    createdEmails.push(email);

    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'valid-password-123',
        name: 'Me Tester',
      }),
    });
    assert.equal(signupRes.status, 201);
    const { token, user } = await signupRes.json();

    const noTokenRes = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(noTokenRes.status, 401);

    const garbageRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer not.a.jwt' },
    });
    assert.equal(garbageRes.status, 401);

    const wrongSecretToken = jwt.sign(
      { sub: user.id },
      'a-completely-different-secret-that-is-32-chars',
      { algorithm: 'HS256', expiresIn: '7d' }
    );
    const wrongSecretRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${wrongSecretToken}` },
    });
    assert.equal(wrongSecretRes.status, 401);

    const expiredToken = jwt.sign({ sub: user.id }, getJwtSecret(), {
      algorithm: 'HS256',
      expiresIn: -10,
    });
    const expiredRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(expiredRes.status, 401);

    const validRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `bearer ${token}` },
    });
    const validBody = await validRes.json();

    assert.equal(validRes.status, 200);
    assert.deepEqual(validBody.user, user);
  });

  test('stored passwordHash in the database is hashed with bcrypt ($2...)', async () => {
    const email = makeTestEmail();
    const plainPassword = 'plain-password-check-123';
    createdEmails.push(email);

    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: plainPassword,
        name: 'Hash Checker',
      }),
    });
    assert.equal(signupRes.status, 201);

    const dbUser = await prisma.user.findUnique({ where: { email } });
    assert.ok(dbUser);
    assert.notEqual(dbUser.passwordHash, plainPassword);
    assert.ok(dbUser.passwordHash.startsWith('$2'));
  });

  test('requireAuth + requireRole("ADMIN") allows ADMIN (200), blocks FAN (403), and blocks unauthenticated (401)', async () => {
    const fanEmail = makeTestEmail();
    const adminEmail = makeTestEmail();
    createdEmails.push(fanEmail, adminEmail);

    const fanRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: fanEmail,
        password: 'fan-password-123',
        name: 'Regular Fan',
      }),
    });
    assert.equal(fanRes.status, 201);
    const { token: fanToken } = await fanRes.json();

    const adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        name: 'Throwaway Admin',
        passwordHash: await hashPassword('admin-password-123'),
        role: 'ADMIN',
      },
    });
    const adminToken = signToken(adminUser.id);

    const miniApp = express();
    miniApp.get(
      '/admin-only',
      requireAuth,
      requireRole('ADMIN'),
      (req, res) => {
        res.json({ ok: true, role: req.user.role });
      }
    );

    const miniServer = await startTestServer(miniApp);
    try {
      const { port } = miniServer.address();
      const miniBase = `http://127.0.0.1:${port}`;

      const unauthRes = await fetch(`${miniBase}/admin-only`);
      assert.equal(unauthRes.status, 401);

      const forbiddenRes = await fetch(`${miniBase}/admin-only`, {
        headers: { Authorization: `Bearer ${fanToken}` },
      });
      assert.equal(forbiddenRes.status, 403);

      const allowedRes = await fetch(`${miniBase}/admin-only`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const allowedBody = await allowedRes.json();
      assert.equal(allowedRes.status, 200);
      assert.deepEqual(allowedBody, { ok: true, role: 'ADMIN' });
    } finally {
      await closeTestServer(miniServer);
    }
  });

  test('login brute-force guard blocks 9th attempt after 8 failures while leaving other emails and successful logins unaffected', async () => {
    const emailA = makeTestEmail();
    const emailB = makeTestEmail();
    const passwordA = 'correct-password-123';
    const passwordB = 'other-password-123';
    createdEmails.push(emailA, emailB);

    await prisma.user.createMany({
      data: [
        {
          email: emailA,
          name: 'Brute Force Target',
          passwordHash: await hashPassword(passwordA),
          role: 'FAN',
        },
        {
          email: emailB,
          name: 'Other User',
          passwordHash: await hashPassword(passwordB),
          role: 'FAN',
        },
      ],
    });

    let nowMs = 1_000_000;
    const limiter = createSlidingWindowLimiter({
      max: 8,
      windowMs: 15 * 60_000,
      now: () => nowMs,
    });

    const miniApp = express();
    miniApp.use(express.json({ limit: '10kb' }));
    miniApp.use('/api/auth', createAuthRouter({ prisma, loginLimiter: limiter }));
    miniApp.use(errorHandler);

    const miniServer = await startTestServer(miniApp);
    try {
      const { port } = miniServer.address();
      const miniBase = `http://127.0.0.1:${port}`;

      // Successful logins do not count toward failures
      for (let i = 0; i < 9; i += 1) {
        const okRes = await fetch(`${miniBase}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: emailA, password: passwordA }),
        });
        assert.equal(okRes.status, 200);
      }

      // 8 wrong passwords -> 401 each
      for (let i = 0; i < 8; i += 1) {
        const failRes = await fetch(`${miniBase}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: emailA, password: 'wrong-password' }),
        });
        assert.equal(failRes.status, 401);
      }

      // 9th attempt is 429 even with the right password
      const lockedRes = await fetch(`${miniBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailA, password: passwordA }),
      });
      const lockedBody = await lockedRes.json();
      assert.equal(lockedRes.status, 429);
      assert.equal(
        lockedBody.error,
        'Too many failed attempts. Try again later.'
      );
      assert.ok(lockedBody.retryAfterSeconds >= 1);
      assert.ok(Number(lockedRes.headers.get('retry-after')) >= 1);

      // Different email on the same IP is unaffected
      const otherOk = await fetch(`${miniBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailB, password: passwordB }),
      });
      assert.equal(otherOk.status, 200);

      // Advancing past 15 minutes clears the lockout
      nowMs += 15 * 60_000;
      const unlockedRes = await fetch(`${miniBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailA, password: passwordA }),
      });
      assert.equal(unlockedRes.status, 200);
    } finally {
      await closeTestServer(miniServer);
    }
  });
});
