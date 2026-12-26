import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { prisma } from '../db/prisma.js';
import { createActivityTracker } from '../realtime/activity.js';
import { ballBus } from '../realtime/ballBus.js';
import { createMatchSimulator } from '../simulator/service.js';
import {
  cleanupTestData,
  createSeededRng,
  createTestMatch,
} from '../testHelpers.js';
import { startCommentaryWorker } from './worker.js';

function waitUntil(predicate, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(async () => {
      try {
        if (await predicate()) {
          clearInterval(timer);
          resolve();
        } else if (Date.now() - start > timeoutMs) {
          clearInterval(timer);
          reject(new Error('Timed out waiting for condition'));
        }
      } catch (err) {
        clearInterval(timer);
        reject(err);
      }
    }, 20);
  });
}

describe('commentary worker', () => {
  const createdMatchIds = [];

  after(async () => {
    await cleanupTestData({ matchIds: createdMatchIds });
    await prisma.$disconnect();
  });

  test('upgrades valid AI lines, keeps invalid/error lines as template, and skips inactive matches', async () => {
    const activeMatch = await createTestMatch({
      teamA: 'Midnight XI',
      teamB: 'Teal Strikers',
    });
    const inactiveMatch = await createTestMatch({
      teamA: 'Midnight XI',
      teamB: 'Teal Strikers',
    });
    createdMatchIds.push(activeMatch.id, inactiveMatch.id);

    const simulator = createMatchSimulator({
      prisma,
      ballBus,
      rng: createSeededRng(77),
    });

    const broadcasts = [];
    const fakeBroadcaster = {
      broadcast(matchId, message) {
        broadcasts.push({ matchId, message });
      },
    };

    const activeTracker = createActivityTracker();
    activeTracker.touch(activeMatch.id);

    let mode = 'valid';
    let aiCallCount = 0;

    const fakeAi = {
      isConfigured() {
        return true;
      },
      async generateJson({ prompt }) {
        aiCallCount += 1;
        const balls = JSON.parse(prompt);
        if (balls.some((b) => b.batter === undefined)) {
          throw new Error('Unexpected ball payload');
        }

        if (mode === 'throw') {
          throw new Error('Simulated AI outage');
        }

        if (mode === 'invalid') {
          return {
            lines: [
              {
                seq: balls[0].seq,
                text: 'Smacked through cover for 99 runs!',
              },
            ],
          };
        }

        return {
          lines: balls.map((b) => ({
            seq: b.seq,
            text: `Clean hit by ${b.batter} against ${b.bowler}.`,
          })),
        };
      },
    };

    const stopWorker = startCommentaryWorker({
      prisma,
      ballBus,
      broadcaster: fakeBroadcaster,
      ai: fakeAi,
      activity: activeTracker,
      intervalMs: 40,
      batchSize: 4,
    });

    try {
      // (4) Inactive match: AI must never be called
      await simulator.generateBalls(inactiveMatch.id, 2);
      await new Promise((resolve) => setTimeout(resolve, 120));
      const inactiveRows = await prisma.ball.findMany({
        where: { matchId: inactiveMatch.id },
      });
      assert.equal(aiCallCount, 0);
      assert.ok(inactiveRows.every((b) => b.commentarySource === 'template'));

      // (1) Active match with valid AI lines -> upgraded to "ai" + broadcast
      mode = 'valid';
      await simulator.generateBalls(activeMatch.id, 2);
      await waitUntil(async () => {
        const rows = await prisma.ball.findMany({
          where: { matchId: activeMatch.id, commentarySource: 'ai' },
        });
        return rows.length === 2;
      });
      assert.equal(
        broadcasts.filter((b) => b.message.type === 'commentary').length,
        2
      );

      // (2) Invalid AI line (forbidden word + invented number) -> stays "template"
      mode = 'invalid';
      await simulator.generateBalls(activeMatch.id, 1);
      await new Promise((resolve) => setTimeout(resolve, 120));
      const seq3 = await prisma.ball.findUnique({
        where: { matchId_seq: { matchId: activeMatch.id, seq: 3 } },
      });
      assert.equal(seq3.commentarySource, 'template');

      // (3) Throwing AI -> stays "template", and loop recovers for next batch
      mode = 'throw';
      await simulator.generateBalls(activeMatch.id, 1);
      await new Promise((resolve) => setTimeout(resolve, 120));
      const seq4 = await prisma.ball.findUnique({
        where: { matchId_seq: { matchId: activeMatch.id, seq: 4 } },
      });
      assert.equal(seq4.commentarySource, 'template');

      mode = 'valid';
      await simulator.generateBalls(activeMatch.id, 1);
      await waitUntil(async () => {
        const seq5 = await prisma.ball.findUnique({
          where: { matchId_seq: { matchId: activeMatch.id, seq: 5 } },
        });
        return seq5?.commentarySource === 'ai';
      });
    } finally {
      stopWorker();
    }
  });

  test('NON-BLOCKING: hanging AI promise never delays ball generation or ballBus emit', async () => {
    const match = await createTestMatch();
    createdMatchIds.push(match.id);

    const simulator = createMatchSimulator({
      prisma,
      ballBus,
      rng: createSeededRng(99),
    });

    const emitted = [];
    const onBall = (ball) => {
      if (ball.matchId === match.id) {
        emitted.push(ball);
      }
    };
    ballBus.on('ball', onBall);

    const hangingAi = {
      isConfigured: () => true,
      generateJson: () => new Promise(() => {}),
    };

    const activityTracker = createActivityTracker();
    activityTracker.touch(match.id);

    const stopWorker = startCommentaryWorker({
      prisma,
      ballBus,
      broadcaster: { broadcast: () => {} },
      ai: hangingAi,
      activity: activityTracker,
      intervalMs: 20,
      batchSize: 4,
    });

    try {
      const startMs = Date.now();
      await simulator.generateBalls(match.id, 10);
      const elapsedMs = Date.now() - startMs;

      assert.ok(elapsedMs < 1000, `Expected < 1000ms, got ${elapsedMs}ms`);
      assert.equal(emitted.length, 10);

      const dbBalls = await prisma.ball.findMany({
        where: { matchId: match.id },
        orderBy: { seq: 'asc' },
      });
      assert.equal(dbBalls.length, 10);
      for (const b of dbBalls) {
        assert.ok(typeof b.commentary === 'string' && b.commentary.length > 0);
        assert.equal(b.commentarySource, 'template');
      }
    } finally {
      ballBus.off('ball', onBall);
      stopWorker();
    }
  });
});
