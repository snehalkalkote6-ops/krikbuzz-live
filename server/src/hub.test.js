import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { WebSocket } from 'ws';
import { prisma } from './db/prisma.js';
import { ballBus } from './realtime/ballBus.js';
import { createMatchSimulator } from './simulator/service.js';
import {
  cleanupTestData,
  closeHttpHubServer,
  createSeededRng,
  createTestMatch,
  startHttpHubServer,
} from './testHelpers.js';

function connectClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];

    ws.on('message', (data) => {
      messages.push(JSON.parse(data.toString()));
    });
    ws.once('open', () => resolve({ ws, messages }));
    ws.once('error', reject);
  });
}

function waitForCount(messages, expectedCount, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    if (messages.length >= expectedCount) {
      resolve();
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      if (messages.length >= expectedCount) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(
          new Error(
            `Timed out waiting for ${expectedCount} messages (got ${messages.length})`
          )
        );
      }
    }, 10);
  });
}

function waitForClose(url, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error('Timed out waiting for close'));
    }, timeoutMs);

    ws.once('close', (code, reasonBuffer) => {
      clearTimeout(timer);
      resolve({ code, reason: reasonBuffer.toString() });
    });
    ws.once('error', () => {});
  });
}

async function closeSocket(ws) {
  if (!ws || ws.readyState === WebSocket.CLOSED) {
    return;
  }
  await new Promise((resolve) => {
    ws.once('close', resolve);
    ws.close();
  });
}

describe('WebSocket hub replay, live fan-out, and isolation', () => {
  const createdMatchIds = [];
  const openSockets = new Set();
  let ctx;
  let simulator;

  function trackSocket(ws) {
    openSockets.add(ws);
    ws.once('close', () => openSockets.delete(ws));
    return ws;
  }

  before(async () => {
    ctx = await startHttpHubServer();
    simulator = createMatchSimulator({
      prisma,
      ballBus,
      rng: createSeededRng(42),
    });
  });

  after(async () => {
    for (const ws of openSockets) {
      ws.terminate();
    }
    openSockets.clear();
    await closeHttpHubServer(ctx);
    await cleanupTestData({ matchIds: createdMatchIds });
    await prisma.$disconnect();
  });

  test('default channel replays 30 balls from since=0 and streams 10 live balls with only type "ball"', async () => {
    const match = await createTestMatch();
    createdMatchIds.push(match.id);

    await simulator.generateBalls(match.id, 30);

    const { ws, messages } = await connectClient(
      `${ctx.wsBaseUrl}/ws?matchId=${match.id}&since=0`
    );
    trackSocket(ws);

    await waitForCount(messages, 30);
    await simulator.generateBalls(match.id, 10);
    await waitForCount(messages, 40);

    assert.equal(messages.length, 40);
    messages.forEach((msg, index) => {
      assert.equal(msg.type, 'ball');
      assert.equal(msg.seq, index + 1);
    });

    await closeSocket(ws);
  });

  test('since=20, since=latest, and since>latest clamping work as expected', async () => {
    const match = await createTestMatch();
    createdMatchIds.push(match.id);

    await simulator.generateBalls(match.id, 30);

    // since=20 receives 21..30
    const c1 = await connectClient(
      `${ctx.wsBaseUrl}/ws?matchId=${match.id}&since=20`
    );
    trackSocket(c1.ws);
    await waitForCount(c1.messages, 10);
    assert.deepEqual(
      c1.messages.map((m) => m.seq),
      [21, 22, 23, 24, 25, 26, 27, 28, 29, 30]
    );
    await closeSocket(c1.ws);

    // since=latest receives nothing until new balls arrive
    const c2 = await connectClient(
      `${ctx.wsBaseUrl}/ws?matchId=${match.id}&since=30`
    );
    trackSocket(c2.ws);
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(c2.messages.length, 0);

    // since > latest is clamped to 30 and receives new live balls cleanly
    const c3 = await connectClient(
      `${ctx.wsBaseUrl}/ws?matchId=${match.id}&since=999`
    );
    trackSocket(c3.ws);
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(c3.messages.length, 0);

    await simulator.generateBalls(match.id, 2);
    await waitForCount(c2.messages, 2);
    await waitForCount(c3.messages, 2);

    assert.deepEqual(
      c2.messages.map((m) => m.seq),
      [31, 32]
    );
    assert.deepEqual(
      c3.messages.map((m) => m.seq),
      [31, 32]
    );

    await closeSocket(c2.ws);
    await closeSocket(c3.ws);
  });

  test('RACE: connecting with since=0 while generating 40 balls yields exact 1..340 with no gaps or duplicates', async () => {
    const match = await createTestMatch({ oversPerInnings: 20 });
    createdMatchIds.push(match.id);

    await simulator.generateBalls(match.id, 300);

    const connectPromise = connectClient(
      `${ctx.wsBaseUrl}/ws?matchId=${match.id}&since=0`
    );
    const generatePromise = simulator.generateBalls(match.id, 40);

    const [{ ws, messages }] = await Promise.all([
      connectPromise,
      generatePromise,
    ]);
    trackSocket(ws);

    await waitForCount(messages, 340, 10000);
    // Give any duplicate a brief moment to show up if buggy
    await new Promise((resolve) => setTimeout(resolve, 50));

    assert.equal(messages.length, 340);
    for (let i = 0; i < 340; i += 1) {
      assert.equal(messages[i].seq, i + 1);
    }

    await closeSocket(ws);
  });

  test('reconnect replays exact missed balls in order without duplicates', async () => {
    const match = await createTestMatch();
    createdMatchIds.push(match.id);

    const c1 = await connectClient(`${ctx.wsBaseUrl}/ws?matchId=${match.id}`);
    trackSocket(c1.ws);

    // Wait briefly for initial lastSeq read inside hub before generating
    await new Promise((resolve) => setTimeout(resolve, 40));
    await simulator.generateBalls(match.id, 5);
    await waitForCount(c1.messages, 5);

    const lastSeen = c1.messages[c1.messages.length - 1].seq;
    assert.equal(lastSeen, 5);
    await closeSocket(c1.ws);

    await simulator.generateBalls(match.id, 15);

    const c2 = await connectClient(
      `${ctx.wsBaseUrl}/ws?matchId=${match.id}&since=${lastSeen}`
    );
    trackSocket(c2.ws);
    await waitForCount(c2.messages, 15);

    await simulator.generateBalls(match.id, 3);
    await waitForCount(c2.messages, 18);

    assert.equal(c2.messages.length, 18);
    for (let i = 0; i < 18; i += 1) {
      assert.equal(c2.messages[i].seq, 6 + i);
    }

    await closeSocket(c2.ws);
  });

  test('fan-out: 50 concurrent clients all receive 8 balls in order under 1000ms from emit', async () => {
    const match = await createTestMatch();
    createdMatchIds.push(match.id);

    const emitTimes = new Map();
    const recordEmit = (ball) => {
      if (ball.matchId === match.id) {
        emitTimes.set(ball.seq, Date.now());
      }
    };
    ballBus.on('ball', recordEmit);

    try {
      const clients = await Promise.all(
        Array.from({ length: 50 }, async () => {
          const ws = new WebSocket(
            `${ctx.wsBaseUrl}/ws?matchId=${match.id}&since=0`
          );
          trackSocket(ws);
          const timedMessages = [];
          ws.on('message', (data) => {
            const receiveTime = Date.now();
            const msg = JSON.parse(data.toString());
            timedMessages.push({ msg, receiveTime });
          });
          await new Promise((resolve, reject) => {
            ws.once('open', resolve);
            ws.once('error', reject);
          });
          return { ws, timedMessages };
        })
      );

      // Allow all 50 connections to finish initial DB check/registration
      await new Promise((resolve) => setTimeout(resolve, 60));
      await simulator.generateBalls(match.id, 8);

      await Promise.all(
        clients.map((c) => waitForCount(c.timedMessages, 8, 5000))
      );

      let maxDelayMs = 0;
      for (const client of clients) {
        assert.equal(client.timedMessages.length, 8);
        client.timedMessages.forEach(({ msg, receiveTime }, idx) => {
          assert.equal(msg.seq, idx + 1);
          const emitTime = emitTimes.get(msg.seq);
          assert.ok(typeof emitTime === 'number');
          maxDelayMs = Math.max(maxDelayMs, receiveTime - emitTime);
        });
      }

      assert.ok(
        maxDelayMs < 1000,
        `Expected max fan-out delay < 1000ms, got ${maxDelayMs}ms`
      );

      await Promise.all(clients.map((c) => closeSocket(c.ws)));
    } finally {
      ballBus.off('ball', recordEmit);
    }
  });

  test('isolation, events=all broadcast, bad input 1008 close, and clientCount cleanup', async () => {
    const matchA = await createTestMatch();
    const matchB = await createTestMatch();
    createdMatchIds.push(matchA.id, matchB.id);

    const defaultA = await connectClient(
      `${ctx.wsBaseUrl}/ws?matchId=${matchA.id}&since=0`
    );
    const allA = await connectClient(
      `${ctx.wsBaseUrl}/ws?matchId=${matchA.id}&since=0&events=all`
    );
    trackSocket(defaultA.ws);
    trackSocket(allA.ws);

    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(ctx.hub.clientCount(matchA.id), 2);

    // Match B balls must never go to Match A clients
    await simulator.generateBalls(matchB.id, 3);
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(defaultA.messages.length, 0);
    assert.equal(allA.messages.length, 0);

    // broadcast goes only to events=all clients
    ctx.hub.broadcast(matchA.id, { type: 'chat', text: 'hello' });
    await waitForCount(allA.messages, 1);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(defaultA.messages.length, 0);
    assert.deepEqual(allA.messages[0], { type: 'chat', text: 'hello' });

    await closeSocket(defaultA.ws);
    await closeSocket(allA.ws);

    // Wait briefly for server close handlers to run
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(ctx.hub.clientCount(matchA.id), 0);

    // Bad query parameters close with 1008
    const badUrls = [
      `${ctx.wsBaseUrl}/ws`,
      `${ctx.wsBaseUrl}/ws?matchId=nonexistent-match-xyz`,
      `${ctx.wsBaseUrl}/ws?matchId=${matchA.id}&since=abc`,
      `${ctx.wsBaseUrl}/ws?matchId=${matchA.id}&since=-1`,
    ];
    for (const url of badUrls) {
      const result = await waitForClose(url);
      assert.equal(result.code, 1008);
    }
  });
});
