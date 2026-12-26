import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildCatchUp, describeSummary, summarizeBalls } from './summaries.js';

function makeBall({
  seq,
  createdAt,
  runsBatter = 0,
  extraType = 'NONE',
  extraRuns = 0,
  isLegal = true,
  isWicket = false,
  commentary = `Ball ${seq}`,
  score = { runs: 10, wickets: 0, legalBalls: 1, overs: '0.1', runRate: 60 },
}) {
  return {
    type: 'ball',
    seq,
    createdAt,
    runsBatter,
    extraType,
    extraRuns,
    totalRuns: runsBatter + extraRuns,
    isLegal,
    isWicket,
    commentary,
    score,
  };
}

describe('summaries pure helpers', () => {
  test('summarizeBalls counts runs, wickets, fours, sixes, extras, and key moments accurately', () => {
    const balls = [
      makeBall({
        seq: 1,
        createdAt: '2026-12-26T10:00:00.000Z',
        runsBatter: 4,
        commentary: 'Four!',
      }),
      makeBall({
        seq: 2,
        createdAt: '2026-12-26T10:00:05.000Z',
        extraType: 'WIDE',
        extraRuns: 5,
        isLegal: false,
        commentary: 'Wide 5!',
      }),
      makeBall({
        seq: 3,
        createdAt: '2026-12-26T10:00:10.000Z',
        extraType: 'NO_BALL',
        extraRuns: 1,
        runsBatter: 6,
        isLegal: false,
        commentary: 'No-ball six!',
      }),
      makeBall({
        seq: 4,
        createdAt: '2026-12-26T10:00:15.000Z',
        extraType: 'BYE',
        extraRuns: 4,
        isLegal: true,
        commentary: 'Four byes',
      }),
      makeBall({
        seq: 5,
        createdAt: '2026-12-26T10:00:20.000Z',
        runsBatter: 0,
        isWicket: true,
        commentary: 'Bowled!',
        score: { runs: 20, wickets: 1, legalBalls: 3, overs: '0.3', runRate: 40 },
      }),
    ];

    const summary = summarizeBalls(balls);

    assert.equal(summary.count, 5);
    assert.equal(summary.firstSeq, 1);
    assert.equal(summary.lastSeq, 5);
    // 4 + 5 + 7 + 4 + 0 = 20
    assert.equal(summary.runs, 20);
    assert.equal(summary.wickets, 1);
    assert.equal(summary.legalBalls, 3);
    // Only NONE/NO_BALL count as fours/sixes (not wide 5 or bye 4)
    assert.equal(summary.fours, 1);
    assert.equal(summary.sixes, 1);
    // 0 + 5 + 1 + 4 + 0 = 10
    assert.equal(summary.extras, 10);
    assert.deepEqual(summary.toScore, {
      runs: 20,
      wickets: 1,
      legalBalls: 3,
      overs: '0.3',
      runRate: 40,
    });
    assert.deepEqual(summary.keyMoments, [
      { seq: 5, text: 'Bowled!' },
      { seq: 3, text: 'No-ball six!' },
    ]);
  });

  test('buildCatchUp uses latest ball createdAt, includes edge balls, and returns null for empty input', () => {
    assert.equal(buildCatchUp([], 30), null);

    const balls = [
      makeBall({
        seq: 1,
        createdAt: '2026-12-26T10:00:00.000Z',
        runsBatter: 1,
      }),
      makeBall({
        seq: 2,
        createdAt: '2026-12-26T10:00:10.000Z',
        runsBatter: 2,
      }),
      makeBall({
        seq: 3,
        createdAt: '2026-12-26T10:00:40.000Z',
        runsBatter: 4,
        score: { runs: 7, wickets: 0, legalBalls: 3, overs: '0.3', runRate: 14 },
      }),
    ];

    // Window = 30s before 10:00:40 -> cutoff is 10:00:10 inclusive (balls 2 and 3)
    const catchUp = buildCatchUp(balls, 30);
    assert.equal(catchUp.windowSeconds, 30);
    assert.equal(catchUp.count, 2);
    assert.equal(catchUp.firstSeq, 2);
    assert.equal(catchUp.lastSeq, 3);
    assert.equal(catchUp.runs, 6);
  });

  test('describeSummary formats sentences using only numbers present in summary', () => {
    const summary = {
      count: 7,
      runs: 24,
      wickets: 1,
      fours: 2,
      sixes: 1,
      toScore: { runs: 52, wickets: 3, overs: '4.1' },
    };

    const text = describeSummary(summary);
    assert.equal(
      text,
      'In this window: 24 runs and 1 wicket from 7 balls, with 2 fours and 1 six. Score now 52/3 after 4.1 overs.'
    );
    assert.equal(describeSummary(null), 'No balls in this window.');
  });
});
