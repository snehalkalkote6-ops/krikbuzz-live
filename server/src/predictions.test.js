import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { prisma } from './db/prisma.js';
import { bucketForRuns, pointsFor } from './engine/predictions.js';
import { ballBus } from './realtime/ballBus.js';
import { startPredictionScorer } from './realtime/predictionScorer.js';
import { scoreOver } from './services/predictionService.js';
import { createMatchSimulator } from './simulator/service.js';
import {
  cleanupTestData,
  closeHttpHubServer,
  createSeededRng,
  createTestMatch,
  createTestUser,
  startHttpHubServer,
} from './testHelpers.js';

describe('Predictions, locking, scoring, and leaderboard', () => {
  const createdMatchIds = [];
  const createdUserIds = [];
  let ctx;
  let simulator;

  before(async () => {
    ctx = await startHttpHubServer();
    simulator = createMatchSimulator({
      prisma,
      ballBus,
      rng: createSeededRng(2026),
    });
  });

  after(async () => {
    await closeHttpHubServer(ctx);
    await cleanupTestData({
      matchIds: createdMatchIds,
      userIds: createdUserIds,
    });
    await prisma.$disconnect();
  });

  test('prediction window advances after first ball of over 1 and when innings completes', async () => {
    const match = await createTestMatch({ oversPerInnings: 1 });
    createdMatchIds.push(match.id);

    const w1Res = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions/window`
    );
    assert.equal(w1Res.status, 200);
    assert.deepEqual(await w1Res.json(), { open: { innings: 1, nextOver: 1 } });

    await simulator.generateBalls(match.id, 1);

    const w2Res = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions/window`
    );
    assert.equal(w2Res.status, 200);
    assert.deepEqual(await w2Res.json(), { open: null });

    // Finish innings 1 (6 legal balls for oversPerInnings: 1)
    while (true) {
      await simulator.generateBalls(match.id, 1);
      const inn1 = await prisma.innings.findUnique({
        where: { matchId_number: { matchId: match.id, number: 1 } },
      });
      if (inn1.status === 'COMPLETED') {
        break;
      }
    }

    const w3Res = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions/window`
    );
    assert.equal(w3Res.status, 200);
    assert.deepEqual(await w3Res.json(), { open: { innings: 2, nextOver: 1 } });
  });

  test('auth, validation, lock after first ball, and duplicate rejection', async () => {
    const match = await createTestMatch({ oversPerInnings: 2 });
    createdMatchIds.push(match.id);

    const u1 = await createTestUser({ name: 'Fan One' });
    const u2 = await createTestUser({ name: 'Fan Two' });
    createdUserIds.push(u1.user.id, u2.user.id);

    // No token -> 401
    const unauth = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
      }
    );
    assert.equal(unauth.status, 401);

    // Unknown match -> 404
    const unknownMatch = await fetch(
      `${ctx.httpBaseUrl}/api/matches/missing-match-xyz/predictions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${u1.token}`,
        },
        body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
      }
    );
    assert.equal(unknownMatch.status, 404);

    // Invalid bucket "7-8" -> 400
    const badBucket = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${u1.token}`,
        },
        body: JSON.stringify({ innings: 1, over: 1, bucket: '7-8' }),
      }
    );
    assert.equal(badBucket.status, 400);

    // Invalid innings 0 -> 400
    const badInnings = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${u1.token}`,
        },
        body: JSON.stringify({ innings: 0, over: 1, bucket: '0-5' }),
      }
    );
    assert.equal(badInnings.status, 400);

    // Before balls: predicting over 1 succeeds (201)
    const okOver1 = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${u1.token}`,
        },
        body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
      }
    );
    assert.equal(okOver1.status, 201);

    // Duplicate same user + same over -> 409 and only 1 row exists
    const dupOver1 = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${u1.token}`,
        },
        body: JSON.stringify({ innings: 1, over: 1, bucket: '11+' }),
      }
    );
    assert.equal(dupOver1.status, 409);

    const dupRows = await prisma.prediction.count({
      where: {
        userId: u1.user.id,
        matchId: match.id,
        inningsNumber: 1,
        over: 1,
      },
    });
    assert.equal(dupRows, 1);

    // After 1st ball is stored (over 1 still in progress), over 1 is LOCKED (409) and over 2 is OPEN (201)
    await simulator.generateBalls(match.id, 1);

    const lockedOver1 = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${u2.token}`,
        },
        body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
      }
    );
    const lockedBody = await lockedOver1.json();
    assert.equal(lockedOver1.status, 409);
    assert.equal(lockedBody.error, 'Predictions for this over are locked');
    assert.deepEqual(lockedBody.open, { innings: 1, nextOver: 2 });

    const okOver2 = await fetch(
      `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${u2.token}`,
        },
        body: JSON.stringify({ innings: 1, over: 2, bucket: '11+' }),
      }
    );
    assert.equal(okOver2.status, 201);
  });

  test('automatic scoring, idempotency, leaderboard order/privacy, and GET /me isolation', async () => {
    const match = await createTestMatch({ oversPerInnings: 2 });
    createdMatchIds.push(match.id);

    const uLow = await createTestUser({ name: 'Alpha Predictor' });
    const uMid = await createTestUser({ name: 'Beta Predictor' });
    const uHigh = await createTestUser({ name: 'Gamma Predictor' });
    createdUserIds.push(uLow.user.id, uMid.user.id, uHigh.user.id);

    const choices = [
      { account: uLow, bucket: '0-5' },
      { account: uMid, bucket: '6-10' },
      { account: uHigh, bucket: '11+' },
    ];

    for (const { account, bucket } of choices) {
      const res = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${account.token}`,
          },
          body: JSON.stringify({ innings: 1, over: 1, bucket }),
        }
      );
      assert.equal(res.status, 201);
    }

    const stopScorer = startPredictionScorer({
      prisma,
      ballBus,
      hub: ctx.hub,
    });

    try {
      // Generate balls until over 2 has begun
      while (true) {
        await simulator.generateBalls(match.id, 1);
        const latestBall = await prisma.ball.findFirst({
          where: { matchId: match.id, inningsNumber: 1 },
          orderBy: { seq: 'desc' },
        });
        if (latestBall && latestBall.over >= 2) {
          break;
        }
      }

      // Poll DB up to 3s for scorer to finish updating all 3 predictions
      const deadline = Date.now() + 3000;
      let dbPreds = [];
      while (Date.now() < deadline) {
        dbPreds = await prisma.prediction.findMany({
          where: { matchId: match.id, inningsNumber: 1, over: 1 },
        });
        if (dbPreds.length === 3 && dbPreds.every((p) => p.points !== null)) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }

      assert.equal(dbPreds.length, 3);
      assert.ok(dbPreds.every((p) => p.points !== null));

      // Independently recompute over 1 runs from stored balls
      const over1Balls = await prisma.ball.findMany({
        where: { matchId: match.id, inningsNumber: 1, over: 1 },
      });
      const actualRuns = over1Balls.reduce(
        (sum, b) => sum + b.runsBatter + b.extraRuns,
        0
      );
      const expectedActualBucket = bucketForRuns(actualRuns);

      for (const pred of dbPreds) {
        const expectedPoints = pointsFor(pred.bucket, expectedActualBucket);
        assert.equal(pred.actualBucket, expectedActualBucket);
        assert.equal(pred.points, expectedPoints);
        assert.ok(pred.scoredAt instanceof Date);
      }

      // Idempotency: calling scoreOver again updates 0 rows and preserves points
      const rerun = await scoreOver(prisma, match.id, 1, 1);
      assert.equal(rerun.scored, 0);
      const afterRerun = await prisma.prediction.findMany({
        where: { matchId: match.id, inningsNumber: 1, over: 1 },
      });
      for (const pred of afterRerun) {
        assert.equal(pred.points, pointsFor(pred.bucket, expectedActualBucket));
      }

      // Leaderboard route check (rank, name, points, NO email)
      const lbRes = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/leaderboard`
      );
      assert.equal(lbRes.status, 200);
      const lbBody = await lbRes.json();

      assert.equal(lbBody.leaderboard.length, 3);
      lbBody.leaderboard.forEach((entry, idx) => {
        assert.equal(entry.rank, idx + 1);
        assert.equal('email' in entry, false);
        assert.equal(typeof entry.name, 'string');
        assert.equal(typeof entry.points, 'number');
      });

      // Verify sorting: highest points first, then accuracy, then name
      for (let i = 1; i < lbBody.leaderboard.length; i += 1) {
        const prev = lbBody.leaderboard[i - 1];
        const curr = lbBody.leaderboard[i];
        assert.ok(prev.points >= curr.points);
      }

      // Unknown match leaderboard -> 404
      const missingLb = await fetch(
        `${ctx.httpBaseUrl}/api/matches/missing-match-xyz/leaderboard`
      );
      assert.equal(missingLb.status, 404);

      // GET /me returns only the caller's predictions
      const meRes = await fetch(
        `${ctx.httpBaseUrl}/api/matches/${match.id}/predictions/me`,
        {
          headers: { Authorization: `Bearer ${uLow.token}` },
        }
      );
      assert.equal(meRes.status, 200);
      const meBody = await meRes.json();
      assert.equal(meBody.predictions.length, 1);
      assert.equal(meBody.predictions[0].bucket, '0-5');
      assert.equal(meBody.predictions[0].over, 1);
    } finally {
      stopScorer();
    }
  });
});
