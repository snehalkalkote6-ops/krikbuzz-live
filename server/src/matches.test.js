import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import app from './app.js';
import { hashPassword } from './auth/passwords.js';
import { signToken } from './auth/tokens.js';
import { prisma } from './db/prisma.js';
import { ballBus } from './realtime/ballBus.js';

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

describe('Matches API and simulator integration', () => {
  const testMatchId = `test-${randomUUID()}`;
  const nonSimMatchId = `test-nosim-${randomUUID()}`;
  const createdUserEmails = [];
  const emittedBalls = [];

  let server;
  let baseUrl;
  let fanToken;
  let adminToken;

  function onBall(ball) {
    if (ball.matchId === testMatchId) {
      emittedBalls.push(ball);
    }
  }

  before(async () => {
    ballBus.on('ball', onBall);

    await prisma.match.createMany({
      data: [
        {
          id: testMatchId,
          title: 'Test Simulated Match',
          teamA: 'Test A',
          teamB: 'Test B',
          oversPerInnings: 1,
          status: 'LIVE',
          isSimulated: true,
        },
        {
          id: nonSimMatchId,
          title: 'Test Non-Simulated Match',
          teamA: 'Test A',
          teamB: 'Test B',
          oversPerInnings: 1,
          status: 'SCHEDULED',
          isSimulated: false,
        },
      ],
    });

    const fanEmail = `match-fan-${randomUUID()}@example.com`;
    const adminEmail = `match-admin-${randomUUID()}@example.com`;
    createdUserEmails.push(fanEmail, adminEmail);

    const passwordHash = await hashPassword('test-password-123');
    const fanUser = await prisma.user.create({
      data: {
        email: fanEmail,
        name: 'Match Fan',
        passwordHash,
        role: 'FAN',
      },
    });
    const adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        name: 'Match Admin',
        passwordHash,
        role: 'ADMIN',
      },
    });

    fanToken = signToken(fanUser.id);
    adminToken = signToken(adminUser.id);

    server = await startTestServer();
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    ballBus.off('ball', onBall);
    if (server) {
      await closeTestServer(server);
    }
    await prisma.match.deleteMany({
      where: { id: { in: [testMatchId, nonSimMatchId] } },
    });
    if (createdUserEmails.length > 0) {
      await prisma.user.deleteMany({
        where: { email: { in: createdUserEmails } },
      });
    }
    await prisma.$disconnect();
  });

  test('GET /api/matches includes test match with expected shape and unknown match returns 404', async () => {
    const listRes = await fetch(`${baseUrl}/api/matches`);
    const listBody = await listRes.json();

    assert.equal(listRes.status, 200);
    assert.ok(Array.isArray(listBody.matches));

    const found = listBody.matches.find((m) => m.id === testMatchId);
    assert.ok(found);
    assert.deepEqual(Object.keys(found).sort(), [
      'id',
      'innings',
      'isSimulated',
      'lastSeq',
      'oversPerInnings',
      'score',
      'status',
      'teamA',
      'teamB',
      'title',
    ]);
    assert.equal(found.teamA, 'Test A');
    assert.equal(found.teamB, 'Test B');
    assert.equal(found.innings, null);
    assert.equal(found.score, null);

    const missingRes = await fetch(`${baseUrl}/api/matches/does-not-exist-xyz`);
    const missingBody = await missingRes.json();
    assert.equal(missingRes.status, 404);
    assert.deepEqual(missingBody, { error: 'Match not found' });
  });

  test('POST /api/matches/:id/simulate enforces auth, ADMIN role, and simulated flag', async () => {
    const unauthRes = await fetch(`${baseUrl}/api/matches/${testMatchId}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ balls: 1 }),
    });
    assert.equal(unauthRes.status, 401);

    const fanRes = await fetch(`${baseUrl}/api/matches/${testMatchId}/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ balls: 1 }),
    });
    assert.equal(fanRes.status, 403);

    const nonSimRes = await fetch(
      `${baseUrl}/api/matches/${nonSimMatchId}/simulate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ balls: 1 }),
      }
    );
    assert.equal(nonSimRes.status, 400);
  });

  test('simulating 40 balls keeps seq contiguous, enforces innings transitions, matches recomputed scores, and emits ballBus events in order', async () => {
    const simRes = await fetch(`${baseUrl}/api/matches/${testMatchId}/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ balls: 40 }),
    });
    const simBody = await simRes.json();

    assert.equal(simRes.status, 200);
    assert.deepEqual(simBody, {
      generated: 40,
      firstSeq: 1,
      lastSeq: 40,
    });

    const allBallsRes = await fetch(
      `${baseUrl}/api/matches/${testMatchId}/balls`
    );
    const allBallsBody = await allBallsRes.json();
    assert.equal(allBallsRes.status, 200);
    assert.equal(allBallsBody.balls.length, 40);

    // seq values must be strictly 1..40 with no gaps and ballInOver <= 6
    allBallsBody.balls.forEach((ball, index) => {
      assert.equal(ball.seq, index + 1);
      assert.ok(ball.ballInOver >= 0 && ball.ballInOver <= 6);
    });

    // since=10 returns seq 11..40
    const since10Res = await fetch(
      `${baseUrl}/api/matches/${testMatchId}/balls?since=10`
    );
    const since10Body = await since10Res.json();
    assert.equal(since10Res.status, 200);
    assert.equal(since10Body.balls.length, 30);
    assert.equal(since10Body.balls[0].seq, 11);
    assert.equal(since10Body.balls[29].seq, 40);

    // since=40 returns empty list
    const since40Res = await fetch(
      `${baseUrl}/api/matches/${testMatchId}/balls?since=40`
    );
    const since40Body = await since40Res.json();
    assert.equal(since40Res.status, 200);
    assert.deepEqual(since40Body.balls, []);

    // since=abc returns 400
    const badSinceRes = await fetch(
      `${baseUrl}/api/matches/${testMatchId}/balls?since=abc`
    );
    assert.equal(badSinceRes.status, 400);

    // since=0&limit=5 returns 5 balls
    const limit5Res = await fetch(
      `${baseUrl}/api/matches/${testMatchId}/balls?since=0&limit=5`
    );
    const limit5Body = await limit5Res.json();
    assert.equal(limit5Res.status, 200);
    assert.equal(limit5Body.balls.length, 5);
    assert.deepEqual(
      limit5Body.balls.map((b) => b.seq),
      [1, 2, 3, 4, 5]
    );

    // Group balls by innings and verify transitions + independent score recomputation
    const ballsByInnings = new Map();
    for (const ball of allBallsBody.balls) {
      if (!ballsByInnings.has(ball.innings)) {
        ballsByInnings.set(ball.innings, []);
      }
      ballsByInnings.get(ball.innings).push(ball);
    }

    const dbInnings = await prisma.innings.findMany({
      where: { matchId: testMatchId },
      orderBy: { number: 'asc' },
    });

    assert.ok(dbInnings.length >= 2);
    assert.equal(dbInnings[0].battingTeam, 'Test A');
    assert.equal(dbInnings[0].status, 'COMPLETED');
    assert.equal(dbInnings[0].legalBalls, 6);
    assert.equal(dbInnings[1].battingTeam, 'Test B');

    for (const inningsRow of dbInnings) {
      const inningsBalls = ballsByInnings.get(inningsRow.number) || [];
      assert.ok(inningsBalls.length > 0);

      const recomputedRuns = inningsBalls.reduce(
        (sum, b) => sum + b.runsBatter + b.extraRuns,
        0
      );
      const recomputedWickets = inningsBalls.filter((b) => b.isWicket).length;
      const recomputedLegalBalls = inningsBalls.filter((b) => b.isLegal).length;

      const lastBall = inningsBalls[inningsBalls.length - 1];
      assert.equal(lastBall.score.runs, recomputedRuns);
      assert.equal(lastBall.score.wickets, recomputedWickets);
      assert.equal(lastBall.score.legalBalls, recomputedLegalBalls);

      assert.equal(inningsRow.totalRuns, recomputedRuns);
      assert.equal(inningsRow.wickets, recomputedWickets);
      assert.equal(inningsRow.legalBalls, recomputedLegalBalls);
    }

    // Latest innings matches GET /api/matches/:id
    const matchRes = await fetch(`${baseUrl}/api/matches/${testMatchId}`);
    const matchBody = await matchRes.json();
    assert.equal(matchRes.status, 200);
    const latestDbInnings = dbInnings[dbInnings.length - 1];
    assert.equal(matchBody.match.innings.number, latestDbInnings.number);
    assert.equal(matchBody.match.score.runs, latestDbInnings.totalRuns);
    assert.equal(matchBody.match.score.wickets, latestDbInnings.wickets);
    assert.equal(matchBody.match.score.legalBalls, latestDbInnings.legalBalls);

    // Emitted ballBus "ball" events match the API balls one-to-one and in order
    assert.deepEqual(emittedBalls, allBallsBody.balls);
  });
});
