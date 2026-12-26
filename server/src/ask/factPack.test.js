import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { prisma } from '../db/prisma.js';
import { applyDelivery, calcRunRate, formatOvers } from '../engine/scoring.js';
import { cleanupTestData, createTestMatch } from '../testHelpers.js';
import { buildFactPack, collectNumbers } from './factPack.js';

async function insertBallSequence(matchId, inningsNumber, battingTeam, bowlingTeam, oversPerInnings, events) {
  let state = { runs: 0, wickets: 0, legalBalls: 0 };
  const lastSeqRow = await prisma.ball.findFirst({
    where: { matchId },
    orderBy: { seq: 'desc' },
    select: { seq: true },
  });
  let seq = lastSeqRow ? lastSeqRow.seq : 0;
  let lastComplete = false;

  const created = [];
  for (const item of events) {
    seq += 1;
    const delivery = {
      runsBatter: item.runsBatter ?? 0,
      extraType: item.extraType ?? 'NONE',
      extraRuns: item.extraRuns ?? 0,
      isWicket: item.isWicket ?? false,
      wicketType: item.wicketType ?? null,
      dismissedBatter: item.dismissedBatter ?? null,
    };
    const res = applyDelivery(state, delivery, { oversPerInnings });
    state = res.state;
    lastComplete = res.inningsComplete;

    const row = await prisma.ball.create({
      data: {
        matchId,
        seq,
        inningsNumber,
        over: res.ball.over,
        ballInOver: res.ball.ballInOver,
        isLegal: res.ball.isLegal,
        batter: item.batter,
        bowler: item.bowler,
        runsBatter: delivery.runsBatter,
        extraType: delivery.extraType,
        extraRuns: delivery.extraRuns,
        isWicket: delivery.isWicket,
        wicketType: delivery.wicketType,
        dismissedBatter: delivery.dismissedBatter,
        inningsRuns: res.ball.inningsRuns,
        inningsWickets: res.ball.inningsWickets,
        inningsLegalBalls: res.ball.inningsLegalBalls,
        commentary: 'test',
        commentarySource: 'template',
      },
    });
    created.push(row);
  }

  await prisma.innings.create({
    data: {
      matchId,
      number: inningsNumber,
      battingTeam,
      bowlingTeam,
      totalRuns: state.runs,
      wickets: state.wickets,
      legalBalls: state.legalBalls,
      status: lastComplete ? 'COMPLETED' : 'IN_PROGRESS',
    },
  });

  await prisma.match.update({
    where: { id: matchId },
    data: { lastSeq: seq },
  });

  return created;
}

describe('factPack computation', () => {
  const createdMatchIds = [];

  after(async () => {
    await cleanupTestData({ matchIds: createdMatchIds });
    await prisma.$disconnect();
  });

  test('computes batter, bowler, extras, boundaries, lastOverRuns, lastWicket, and chase facts matching raw balls', async () => {
    const match = await createTestMatch({
      oversPerInnings: 2,
      teamA: 'Midnight XI',
      teamB: 'Teal Strikers',
    });
    createdMatchIds.push(match.id);

    // Innings 1 (2 completed overs = 12 legal balls + extras)
    const inn1Events = [
      { batter: 'Aarav', bowler: 'Zain', runsBatter: 4 },
      { batter: 'Aarav', bowler: 'Zain', extraType: 'WIDE', extraRuns: 1 },
      { batter: 'Aarav', bowler: 'Zain', runsBatter: 6 },
      { batter: 'Aarav', bowler: 'Zain', extraType: 'NO_BALL', extraRuns: 1, runsBatter: 4 },
      { batter: 'Aarav', bowler: 'Zain', extraType: 'BYE', extraRuns: 2 },
      { batter: 'Rohan', bowler: 'Zain', extraType: 'LEG_BYE', extraRuns: 1 },
      { batter: 'Aarav', bowler: 'Zain', isWicket: true, wicketType: 'BOWLED', dismissedBatter: 'Aarav' },
      { batter: 'Kabir', bowler: 'Zain', runsBatter: 0 },
      // Over 2
      { batter: 'Rohan', bowler: 'Karan', runsBatter: 2 },
      { batter: 'Rohan', bowler: 'Karan', isWicket: true, wicketType: 'RUN_OUT', dismissedBatter: 'Rohan' },
      { batter: 'Dev', bowler: 'Karan', extraType: 'WIDE', extraRuns: 2, isWicket: true, wicketType: 'STUMPED', dismissedBatter: 'Dev' },
      { batter: 'Ishan', bowler: 'Karan', runsBatter: 1 },
      { batter: 'Kabir', bowler: 'Karan', runsBatter: 4 },
      { batter: 'Kabir', bowler: 'Karan', runsBatter: 0 },
      { batter: 'Kabir', bowler: 'Karan', runsBatter: 2 },
    ];

    // Innings 2 (chase, 1 completed over + 2 balls into over 2)
    const inn2Events = [
      { batter: 'Tanmay', bowler: 'Arjun', runsBatter: 6 },
      { batter: 'Tanmay', bowler: 'Arjun', extraType: 'WIDE', extraRuns: 1 },
      { batter: 'Tanmay', bowler: 'Arjun', runsBatter: 0 },
      { batter: 'Tanmay', bowler: 'Arjun', extraType: 'BYE', extraRuns: 4 },
      { batter: 'Nikhil', bowler: 'Arjun', runsBatter: 1 },
      { batter: 'Tanmay', bowler: 'Arjun', isWicket: true, wicketType: 'STUMPED', dismissedBatter: 'Tanmay' },
      { batter: 'Omkar', bowler: 'Arjun', runsBatter: 4 },
      // Over 2 (in progress)
      { batter: 'Nikhil', bowler: 'Vikram', extraType: 'NO_BALL', extraRuns: 1, runsBatter: 4 },
      { batter: 'Nikhil', bowler: 'Vikram', runsBatter: 2 },
      { batter: 'Nikhil', bowler: 'Vikram', extraType: 'LEG_BYE', extraRuns: 1 },
    ];

    const inn1Balls = await insertBallSequence(
      match.id,
      1,
      'Midnight XI',
      'Teal Strikers',
      2,
      inn1Events
    );
    const inn2Balls = await insertBallSequence(
      match.id,
      2,
      'Teal Strikers',
      'Midnight XI',
      2,
      inn2Events
    );

    const pack = await buildFactPack(prisma, match.id);
    assert.ok(pack);
    assert.equal(pack.ballsStored, inn1Balls.length + inn2Balls.length);
    assert.equal(pack.match.note, 'Simulated demo match');

    // Independently recompute innings 1 runs
    const inn1Runs = inn1Balls.reduce(
      (sum, b) => sum + b.runsBatter + b.extraRuns,
      0
    );
    assert.equal(pack.previous.number, 1);
    assert.equal(pack.previous.runs, inn1Runs);

    // Independently verify innings 2 (current)
    const cur = pack.current;
    assert.equal(cur.number, 2);

    const inn2Runs = inn2Balls.reduce(
      (sum, b) => sum + b.runsBatter + b.extraRuns,
      0
    );
    const inn2Wickets = inn2Balls.filter((b) => b.isWicket).length;
    const inn2Legal = inn2Balls.filter((b) => b.isLegal).length;

    assert.equal(cur.runs, inn2Runs);
    assert.equal(cur.wickets, inn2Wickets);
    assert.equal(cur.legalBalls, inn2Legal);
    assert.equal(cur.overs, formatOvers(inn2Legal));
    assert.equal(cur.runRate, calcRunRate(inn2Runs, inn2Legal));

    // Extras check in innings 2: wide=1, noBall=1, bye=4, legBye=1 -> total=7
    assert.deepEqual(cur.extras, {
      total: 7,
      wides: 1,
      noBalls: 1,
      byes: 4,
      legByes: 1,
    });

    // Fours & sixes in innings 2: Tanmay 6 (NONE), Omkar 4 (NONE), Nikhil 4 (NO_BALL) -> fours=2, sixes=1
    assert.equal(cur.fours, 2);
    assert.equal(cur.sixes, 1);

    // Nikhil: 1 (NONE) + 4 (NO_BALL) + 2 (NONE) + 0 (LEG_BYE) = 7 runs, 4 balls faced
    const nikhil = cur.topBatters.find((b) => b.name === 'Nikhil');
    assert.deepEqual(nikhil, {
      name: 'Nikhil',
      runs: 7,
      ballsFaced: 4,
      fours: 1,
      sixes: 0,
    });

    // Tanmay: 6 + 0 + 0 (WIDE not counted in ballsFaced) + 0 (BYE) + 0 (STUMPED) = 6 runs, 3 balls faced
    // Wait: Tanmay had: 6 (NONE), WIDE, 0 (NONE), BYE (4), STUMPED (NONE) -> 4 non-wide balls faced!
    const tanmay = cur.topBatters.find((b) => b.name === 'Tanmay');
    assert.deepEqual(tanmay, {
      name: 'Tanmay',
      runs: 6,
      ballsFaced: 4,
      fours: 0,
      sixes: 1,
    });

    // Bowler Arjun: over 1 -> 6 + 1(W) + 0 + 4(BYE ignored!) + 1 + 0(WKT) + 4 = 12 runs conceded, 1 wicket (STUMPED), 1.0 overs
    const arjun = cur.topBowlers.find((b) => b.name === 'Arjun');
    assert.deepEqual(arjun, {
      name: 'Arjun',
      wickets: 1,
      runsConceded: 12,
      overs: '1.0',
    });

    // Bowler Vikram: NO_BALL(+1+4=5) + 2 + LEG_BYE(+1 ignored) = 7 runs conceded, 0 wickets, 0.2 overs
    const vikram = cur.topBowlers.find((b) => b.name === 'Vikram');
    assert.deepEqual(vikram, {
      name: 'Vikram',
      wickets: 0,
      runsConceded: 7,
      overs: '0.2',
    });

    // Innings 1 bowler Karan: RUN_OUT must NOT count as bowler wicket; STUMPED on wide DOES count -> 1 wicket
    const karan = pack.previous.topBowlers.find((b) => b.name === 'Karan');
    assert.equal(karan.wickets, 1);

    // Last completed over in innings 2 is over 1: 6+1+0+4+1+0+4 = 16
    assert.equal(cur.lastOverRuns, 16);

    // Chase facts
    const expectedTarget = inn1Runs + 1;
    const expectedRemaining = 2 * 6 - inn2Legal;
    const expectedRequired = expectedTarget - inn2Runs;
    const expectedRrr = Number(
      ((expectedRequired * 6) / expectedRemaining).toFixed(2)
    );
    assert.equal(cur.target, expectedTarget);
    assert.equal(cur.runsRequired, expectedRequired);
    assert.equal(cur.ballsRemaining, expectedRemaining);
    assert.equal(cur.requiredRunRate, expectedRrr);

    // collectNumbers includes numbers and embedded numbers
    const nums = collectNumbers(pack);
    assert.equal(nums.has(String(expectedTarget)), true);
    assert.equal(nums.has(String(inn2Runs)), true);
    assert.equal(nums.has(cur.overs), true);
    assert.equal(nums.has(String(expectedRrr)), true);
  });
});
