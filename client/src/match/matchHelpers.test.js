import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildAnnouncement,
  formatAccuracyPercent,
  formatDeliveryChip,
  formatOverScoredNote,
  formatTimeAgo,
  getBallTone,
  getThisOverBalls,
  PREDICTION_BUCKETS,
} from './matchHelpers.js';

describe('matchHelpers pure functions', () => {
  test('formatDeliveryChip formats dot, runs, boundaries, wickets, and extras with aria-labels', () => {
    assert.deepEqual(
      formatDeliveryChip({ extraType: 'NONE', runsBatter: 0, isWicket: false }),
      { label: 'dot', ariaLabel: 'Dot ball', kind: 'normal' }
    );
    assert.deepEqual(
      formatDeliveryChip({ extraType: 'NONE', runsBatter: 4, isWicket: false }),
      { label: '4', ariaLabel: 'Four runs', kind: 'boundary' }
    );
    assert.deepEqual(
      formatDeliveryChip({ extraType: 'NONE', runsBatter: 6, isWicket: false }),
      { label: '6', ariaLabel: 'Six runs', kind: 'boundary' }
    );
    assert.deepEqual(
      formatDeliveryChip({
        extraType: 'NONE',
        runsBatter: 0,
        isWicket: true,
      }),
      { label: 'W', ariaLabel: 'Wicket', kind: 'wicket' }
    );
    assert.deepEqual(
      formatDeliveryChip({ extraType: 'WIDE', extraRuns: 1, isWicket: false }),
      { label: 'Wd+1', ariaLabel: 'Wide, 1 run', kind: 'extra' }
    );
    assert.deepEqual(
      formatDeliveryChip({
        extraType: 'NO_BALL',
        extraRuns: 1,
        runsBatter: 4,
        isWicket: false,
      }),
      { label: 'Nb+4', ariaLabel: 'No ball plus 4 runs', kind: 'extra' }
    );
    assert.deepEqual(
      formatDeliveryChip({ extraType: 'BYE', extraRuns: 2, isWicket: false }),
      { label: 'B+2', ariaLabel: '2 byes', kind: 'extra' }
    );
    assert.deepEqual(
      formatDeliveryChip({
        extraType: 'LEG_BYE',
        extraRuns: 1,
        isWicket: false,
      }),
      { label: 'Lb+1', ariaLabel: '1 leg bye', kind: 'extra' }
    );
  });

  test('getThisOverBalls returns up to the last 8 deliveries of the latest over', () => {
    const balls = [
      { seq: 1, innings: 1, over: 1 },
      { seq: 2, innings: 1, over: 2 },
      { seq: 3, innings: 1, over: 2 },
      { seq: 4, innings: 1, over: 2 },
      { seq: 5, innings: 1, over: 2 },
      { seq: 6, innings: 1, over: 2 },
      { seq: 7, innings: 1, over: 2 },
      { seq: 8, innings: 1, over: 2 },
      { seq: 9, innings: 1, over: 2 },
      { seq: 10, innings: 1, over: 2 },
    ];
    const strip = getThisOverBalls(balls);
    assert.deepEqual(
      strip.map((b) => b.seq),
      [3, 4, 5, 6, 7, 8, 9, 10]
    );
  });

  test('getBallTone classifies wickets, sixes, fours, extras, and normal balls', () => {
    assert.equal(getBallTone({ isWicket: true, extraType: 'NONE', runsBatter: 0 }), 'wicket');
    assert.equal(getBallTone({ isWicket: false, extraType: 'NONE', runsBatter: 6 }), 'six');
    assert.equal(getBallTone({ isWicket: false, extraType: 'NO_BALL', runsBatter: 6 }), 'six');
    assert.equal(getBallTone({ isWicket: false, extraType: 'NONE', runsBatter: 4 }), 'four');
    assert.equal(getBallTone({ isWicket: false, extraType: 'WIDE', runsBatter: 0 }), 'extra');
    assert.equal(getBallTone({ isWicket: false, extraType: 'NONE', runsBatter: 1 }), 'normal');
  });

  test('formatTimeAgo formats seconds, minutes, and hours cleanly', () => {
    const ref = Date.parse('2026-12-26T12:00:00.000Z');
    assert.equal(formatTimeAgo('2026-12-26T11:59:45.000Z', ref), '15 seconds ago');
    assert.equal(formatTimeAgo('2026-12-26T11:57:00.000Z', ref), '3 minutes ago');
    assert.equal(formatTimeAgo('2026-12-26T10:00:00.000Z', ref), '2 hours ago');
  });

  test('buildAnnouncement formats wickets and completed overs only', () => {
    const wicketBall = {
      innings: 1,
      over: 7,
      ballInOver: 3,
      isLegal: true,
      isWicket: true,
      batter: 'Aarav Sen',
      dismissedBatter: 'Aarav Sen',
      score: { runs: 61, wickets: 4 },
    };
    assert.equal(
      buildAnnouncement(wicketBall, [wicketBall]),
      'Wicket. Aarav Sen out. Score 61 for 4'
    );

    const overBalls = [
      { innings: 1, over: 8, totalRuns: 4, isLegal: true, isWicket: false },
      { innings: 1, over: 8, totalRuns: 1, isLegal: false, isWicket: false },
      {
        innings: 1,
        over: 8,
        ballInOver: 6,
        totalRuns: 6,
        isLegal: true,
        isWicket: false,
      },
    ];
    assert.equal(
      buildAnnouncement(overBalls[2], overBalls),
      'Over 8 complete, 11 runs'
    );

    assert.equal(
      buildAnnouncement(
        { innings: 1, over: 8, ballInOver: 2, isLegal: true, isWicket: false },
        overBalls
      ),
      null
    );
  });

  test('bucket helpers format notes and accuracy percentages', () => {
    assert.deepEqual(PREDICTION_BUCKETS, ['0-5', '6-10', '11+']);
    assert.equal(
      formatOverScoredNote({ over: 7, runs: 9, bucket: '6-10' }),
      'Over 7 scored: 9 runs -> 6-10'
    );
    assert.equal(formatAccuracyPercent(0.67), '67%');
    assert.equal(formatAccuracyPercent(0), '0%');
  });
});
