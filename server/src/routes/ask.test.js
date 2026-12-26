import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import express from 'express';
import { prisma } from '../db/prisma.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { createSlidingWindowLimiter } from '../services/slidingWindowLimiter.js';
import {
  cleanupTestData,
  createTestMatch,
  createTestUser,
} from '../testHelpers.js';
import { createAskRouter } from './ask.js';

function startMiniAskServer({ ai, limiters }) {
  const miniApp = express();
  miniApp.set('trust proxy', 1);
  miniApp.use(express.json({ limit: '10kb' }));
  miniApp.use(
    '/api/matches/:id/ask',
    createAskRouter({ prisma, ai, limiters })
  );
  miniApp.use(errorHandler);

  return new Promise((resolve) => {
    const server = miniApp.listen(0, () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
      });
    });
  });
}

describe('POST /api/matches/:id/ask route', () => {
  const createdMatchIds = [];
  const createdUserIds = [];
  let match;
  let userAccount;
  let ctx;

  before(async () => {
    match = await createTestMatch();
    createdMatchIds.push(match.id);

    userAccount = await createTestUser({ name: 'Ask Tester' });
    createdUserIds.push(userAccount.user.id);

    const fakeAi = {
      isConfigured: () => false,
    };

    ctx = await startMiniAskServer({
      ai: fakeAi,
      limiters: {
        user: createSlidingWindowLimiter({ max: 10, windowMs: 60_000 }),
        ip: createSlidingWindowLimiter({ max: 5, windowMs: 60_000 }),
      },
    });
  });

  after(async () => {
    if (ctx?.server) {
      await new Promise((resolve) => ctx.server.close(resolve));
    }
    await cleanupTestData({
      matchIds: createdMatchIds,
      userIds: createdUserIds,
    });
    await prisma.$disconnect();
  });

  test('validates match existence, question length, optional auth, and separate rate limits', async () => {
    // Unknown match -> 404
    const missing = await fetch(
      `${ctx.baseUrl}/api/matches/missing-match-xyz/ask`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'What is the score?' }),
      }
    );
    assert.equal(missing.status, 404);

    // 2 chars -> 400
    const tooShort = await fetch(
      `${ctx.baseUrl}/api/matches/${match.id}/ask`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'hi' }),
      }
    );
    assert.equal(tooShort.status, 400);

    // 301 chars -> 400
    const tooLong = await fetch(
      `${ctx.baseUrl}/api/matches/${match.id}/ask`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'a'.repeat(301) }),
      }
    );
    assert.equal(tooLong.status, 400);

    // Garbage token -> 401
    const badAuth = await fetch(
      `${ctx.baseUrl}/api/matches/${match.id}/ask`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer not.a.token',
        },
        body: JSON.stringify({ question: 'What is the score?' }),
      }
    );
    assert.equal(badAuth.status, 401);

    // Anonymous requests: 5 allowed (200 with string answer), 6th -> 429
    for (let i = 1; i <= 5; i += 1) {
      const res = await fetch(`${ctx.baseUrl}/api/matches/${match.id}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'What is the score?' }),
      });
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(typeof body.answer, 'string');
    }

    const anonSixth = await fetch(
      `${ctx.baseUrl}/api/matches/${match.id}/ask`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'What is the score?' }),
      }
    );
    assert.equal(anonSixth.status, 429);

    // Logged-in user: 10 allowed (200 with string answer), 11th -> 429
    for (let i = 1; i <= 10; i += 1) {
      const res = await fetch(`${ctx.baseUrl}/api/matches/${match.id}/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userAccount.token}`,
        },
        body: JSON.stringify({ question: 'What is the score?' }),
      });
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(typeof body.answer, 'string');
    }

    const userEleventh = await fetch(
      `${ctx.baseUrl}/api/matches/${match.id}/ask`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userAccount.token}`,
        },
        body: JSON.stringify({ question: 'What is the score?' }),
      }
    );
    assert.equal(userEleventh.status, 429);
  });
});
