import assert from 'node:assert/strict';
import http from 'node:http';
import { after, describe, test } from 'node:test';
import express from 'express';
import { WebSocket } from 'ws';
import { prisma } from '../db/prisma.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { ballBus } from '../realtime/ballBus.js';
import { attachHub } from '../realtime/hub.js';
import { createSlidingWindowLimiter } from '../services/slidingWindowLimiter.js';
import {
  cleanupTestData,
  createTestMatch,
  createTestUser,
} from '../testHelpers.js';
import { createChatRouter } from './chat.js';

function startMiniChatServer({ ai, limiter }) {
  const miniApp = express();
  miniApp.use(express.json({ limit: '10kb' }));

  let hub;
  const testBroadcaster = {
    broadcast(matchId, message) {
      if (hub) {
        hub.broadcast(matchId, message);
      }
    },
  };

  miniApp.use(
    '/api/matches/:id/chat',
    createChatRouter({
      prisma,
      ai,
      limiter,
      broadcaster: testBroadcaster,
    })
  );
  miniApp.use(errorHandler);

  const server = http.createServer(miniApp);
  hub = attachHub(server, { prisma, ballBus });

  return new Promise((resolve) => {
    server.listen(0, () => {
      const { port } = server.address();
      resolve({
        server,
        hub,
        httpBaseUrl: `http://127.0.0.1:${port}`,
        wsBaseUrl: `ws://127.0.0.1:${port}`,
      });
    });
  });
}

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];
    ws.on('message', (data) => messages.push(JSON.parse(data.toString())));
    ws.once('open', () => resolve({ ws, messages }));
    ws.once('error', reject);
  });
}

describe('fan chat API, rate limiter, moderation, and WS broadcast', () => {
  const createdMatchIds = [];
  const createdUserIds = [];

  after(async () => {
    await cleanupTestData({
      matchIds: createdMatchIds,
      userIds: createdUserIds,
    });
    await prisma.$disconnect();
  });

  test('auth, validation, sliding window rate limit, moderation, WS broadcast, and GET privacy', async () => {
    const match = await createTestMatch();
    createdMatchIds.push(match.id);

    const u1 = await createTestUser({ name: 'Chat Fan One' });
    const u2 = await createTestUser({ name: 'Chat Fan Two' });
    createdUserIds.push(u1.user.id, u2.user.id);

    let aiMode = 'clean';
    const fakeAi = {
      isConfigured: () => true,
      async generateJson() {
        if (aiMode === 'throw') {
          throw new Error('AI outage');
        }
        if (aiMode === 'abusive_high') {
          return { abusive: true, category: 'harassment', confidence: 0.9 };
        }
        if (aiMode === 'abusive_low') {
          return { abusive: true, category: 'harassment', confidence: 0.3 };
        }
        return { abusive: false, category: 'none', confidence: 0.1 };
      },
    };

    const ctx = await startMiniChatServer({
      ai: fakeAi,
      limiter: createSlidingWindowLimiter({ max: 5, windowMs: 10_000 }),
    });

    let wsAll;
    let wsDefault;

    try {
      wsAll = await connectWs(
        `${ctx.wsBaseUrl}/ws?matchId=${match.id}&since=0&events=all`
      );
      wsDefault = await connectWs(
        `${ctx.wsBaseUrl}/ws?matchId=${match.id}&since=0`
      );
      await new Promise((resolve) => setTimeout(resolve, 50));

      // No token -> 401
      const unauth = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'Hello' }),
        }
      );
      assert.equal(unauth.status, 401);

      // Unknown match -> 404
      const missingMatch = await fetch(
        `${ctx.httpBaseUrl}/api/matches/missing-match-xyz/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u1.token}`,
          },
          body: JSON.stringify({ text: 'Hello' }),
        }
      );
      assert.equal(missingMatch.status, 404);

      // Empty and 281-char text -> 400
      const emptyRes = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u1.token}`,
          },
          body: JSON.stringify({ text: '   ' }),
        }
      );
      assert.equal(emptyRes.status, 400);

      const longRes = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u1.token}`,
          },
          body: JSON.stringify({ text: 'a'.repeat(281) }),
        }
      );
      assert.equal(longRes.status, 400);

      // 5 quick messages -> 201, 6th -> 429 with retryAfterSeconds
      for (let i = 1; i <= 5; i += 1) {
        const res = await fetch(
          `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${u1.token}`,
            },
            body: JSON.stringify({ text: `Cheer number ${i}` }),
          }
        );
        assert.equal(res.status, 201);
      }

      const sixthRes = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u1.token}`,
          },
          body: JSON.stringify({ text: 'Message 6' }),
        }
      );
      const sixthBody = await sixthRes.json();
      assert.equal(sixthRes.status, 429);
      assert.ok(sixthBody.retryAfterSeconds >= 1);
      assert.ok(Number(sixthRes.headers.get('retry-after')) >= 1);

      // Second user has independent rate limit
      const u2First = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u2.token}`,
          },
          body: JSON.stringify({ text: 'Great bowling!' }),
        }
      );
      assert.equal(u2First.status, 201);

      // Locally blocked obfuscated text -> 422, not stored, original text not echoed
      const badLocalText = 'You are f.u.c.k terrible';
      const localBlocked = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u2.token}`,
          },
          body: JSON.stringify({ text: badLocalText }),
        }
      );
      const localBlockedText = await localBlocked.text();
      assert.equal(localBlocked.status, 422);
      assert.equal(localBlockedText.includes(badLocalText), false);

      // AI abusive with high confidence (0.9) -> 422, original text not echoed
      aiMode = 'abusive_high';
      const badAiText = 'Mean targeted insult here';
      const aiBlocked = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u2.token}`,
          },
          body: JSON.stringify({ text: badAiText }),
        }
      );
      const aiBlockedText = await aiBlocked.text();
      assert.equal(aiBlocked.status, 422);
      assert.equal(aiBlockedText.includes(badAiText), false);

      // AI abusive with low confidence (0.3) -> 201
      aiMode = 'abusive_low';
      const lowConfRes = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u2.token}`,
          },
          body: JSON.stringify({ text: 'Umpire missed that one' }),
        }
      );
      assert.equal(lowConfRes.status, 201);

      // AI throws -> fail-open allows clean message (201)
      aiMode = 'throw';
      const failOpenRes = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u2.token}`,
          },
          body: JSON.stringify({ text: 'What a close match' }),
        }
      );
      assert.equal(failOpenRes.status, 201);

      // Give WS messages a moment to deliver
      await new Promise((resolve) => setTimeout(resolve, 60));

      // events=all WS client received chat broadcasts; default client received none
      const chatBroadcasts = wsAll.messages.filter((m) => m.type === 'chat');
      assert.equal(chatBroadcasts.length, 8);
      assert.equal(wsDefault.messages.length, 0);

      // GET / returns stored messages oldest-first without email
      const listRes = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`
      );
      const listBody = await listRes.json();
      assert.equal(listRes.status, 200);
      assert.equal(listBody.messages.length, 8);
      assert.equal(listBody.messages[0].text, 'Cheer number 1');
      assert.equal(listBody.messages[7].text, 'What a close match');
      for (const msg of listBody.messages) {
        assert.equal('email' in msg.user, false);
        assert.equal(typeof msg.user.name, 'string');
      }
    } finally {
      wsAll?.ws.terminate();
      wsDefault?.ws.terminate();
      await ctx.hub.close();
      await new Promise((resolve) => ctx.server.close(resolve));
    }
  });

  test('slidingWindowLimiter resets after windowMs using injected clock', () => {
    let nowMs = 1_000_000;
    const limiter = createSlidingWindowLimiter({
      max: 2,
      windowMs: 10_000,
      now: () => nowMs,
    });

    assert.equal(limiter.hit('user-1').allowed, true);
    nowMs += 1000;
    assert.equal(limiter.hit('user-1').allowed, true);

    const blocked = limiter.hit('user-1');
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.retryAfterMs, 9000);

      // Advance past the first hit's 10s window
    nowMs += 9000;
    assert.equal(limiter.hit('user-1').allowed, true);
  });

  test('blocks threat and insult example with HTTP 422 even when AI is unavailable', async () => {
    const match = await createTestMatch();
    createdMatchIds.push(match.id);
    const fan = await createTestUser({ name: 'Chat Fan Three' });
    createdUserIds.push(fan.user.id);

    const ctx = await startMiniChatServer({
      ai: {
        isConfigured: () => true,
        async generateJson() {
          throw new Error('AI outage');
        },
      },
      limiter: createSlidingWindowLimiter({ max: 5, windowMs: 10_000 }),
    });

    try {
      const res = await fetch(`${ctx.httpBaseUrl}/api/matches/${match.id}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fan.token}`,
        },
        body: JSON.stringify({
          text: 'you stupid idiot, I will find you and hurt you',
        }),
      });
      assert.equal(res.status, 422);
    } finally {
      await ctx.hub.close();
      await new Promise((resolve) => ctx.server.close(resolve));
    }
  });

  test('preserves emojis, variation selectors, and ZWJ sequences in chat POST and GET', async () => {
    const match = await createTestMatch();
    createdMatchIds.push(match.id);
    const fan = await createTestUser({ name: 'Emoji Fan' });
    createdUserIds.push(fan.user.id);

    const ctx = await startMiniChatServer({
      ai: {
        isConfigured: () => false,
        async generateJson() {
          throw new Error('Should not run');
        },
      },
      limiter: createSlidingWindowLimiter({ max: 5, windowMs: 10_000 }),
    });

    try {
      const messagesToSend = ['Great shot 🏏🔥👏', 'Family ❤️ 👨‍👩‍👧'];
      for (const text of messagesToSend) {
        const res = await fetch(
          `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${fan.token}`,
            },
            body: JSON.stringify({ text }),
          }
        );
        assert.equal(res.status, 201);
        const body = await res.json();
        assert.equal(body.message.text, text);
      }

      const listRes = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/chat`
      );
      assert.equal(listRes.status, 200);
      const listBody = await listRes.json();
      assert.deepEqual(
        listBody.messages.map((m) => m.text),
        messagesToSend
      );
    } finally {
      await ctx.hub.close();
      await new Promise((resolve) => ctx.server.close(resolve));
    }
  });
});
