import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  applyDelivery,
  buildScore,
  calcRunRate,
  DeliveryError,
  formatOvers,
  validateDelivery,
} from './scoring.js';

function normalDelivery(runsBatter, overrides = {}) {
  return {
    runsBatter,
    extraType: 'NONE',
    extraRuns: 0,
    isWicket: false,
    wicketType: null,
    dismissedBatter: null,
    ...overrides,
  };
}

describe('cricket scoring engine', () => {
  test('scores dot ball, four, and six correctly', () => {
    let state = { runs: 0, wickets: 0, legalBalls: 0 };

    const dot = applyDelivery(state, normalDelivery(0), { oversPerInnings: 20 });
    assert.deepEqual(dot.state, { runs: 0, wickets: 0, legalBalls: 1 });
    assert.equal(dot.ball.isLegal, true);
    assert.equal(dot.ball.over, 1);
    assert.equal(dot.ball.ballInOver, 1);
    assert.equal(dot.ball.totalRuns, 0);

    state = dot.state;
    const four = applyDelivery(state, normalDelivery(4), {
      oversPerInnings: 20,
    });
    assert.deepEqual(four.state, { runs: 4, wickets: 0, legalBalls: 2 });
    assert.equal(four.ball.totalRuns, 4);

    state = four.state;
    const six = applyDelivery(state, normalDelivery(6), { oversPerInnings: 20 });
    assert.deepEqual(six.state, { runs: 10, wickets: 0, legalBalls: 3 });
    assert.equal(six.ball.totalRuns, 6);
  });

  test('scores wides (+1 and +5 boundary) as illegal and keeps over unchanged', () => {
    const start = { runs: 0, wickets: 0, legalBalls: 0 };

    const wide1 = applyDelivery(
      start,
      normalDelivery(0, { extraType: 'WIDE', extraRuns: 1 }),
      { oversPerInnings: 20 }
    );
    assert.equal(wide1.ball.isLegal, false);
    assert.equal(wide1.ball.over, 1);
    assert.equal(wide1.ball.ballInOver, 0);
    assert.equal(wide1.ball.totalRuns, 1);
    assert.deepEqual(wide1.state, { runs: 1, wickets: 0, legalBalls: 0 });

    const wide5 = applyDelivery(
      wide1.state,
      normalDelivery(0, { extraType: 'WIDE', extraRuns: 5 }),
      { oversPerInnings: 20 }
    );
    assert.equal(wide5.ball.isLegal, false);
    assert.equal(wide5.ball.totalRuns, 5);
    assert.deepEqual(wide5.state, { runs: 6, wickets: 0, legalBalls: 0 });
  });

  test('scores no-ball with 6 off the bat as 7 total and illegal', () => {
    const res = applyDelivery(
      { runs: 10, wickets: 1, legalBalls: 6 },
      normalDelivery(6, { extraType: 'NO_BALL', extraRuns: 1 }),
      { oversPerInnings: 20 }
    );
    assert.equal(res.ball.isLegal, false);
    assert.equal(res.ball.over, 2);
    assert.equal(res.ball.ballInOver, 0);
    assert.equal(res.ball.totalRuns, 7);
    assert.deepEqual(res.state, { runs: 17, wickets: 1, legalBalls: 6 });
  });

  test('scores bye 2 and leg-bye 1 as legal deliveries with 0 batter runs', () => {
    const bye2 = applyDelivery(
      { runs: 0, wickets: 0, legalBalls: 0 },
      normalDelivery(0, { extraType: 'BYE', extraRuns: 2 }),
      { oversPerInnings: 20 }
    );
    assert.equal(bye2.ball.isLegal, true);
    assert.equal(bye2.ball.totalRuns, 2);
    assert.deepEqual(bye2.state, { runs: 2, wickets: 0, legalBalls: 1 });

    const legBye1 = applyDelivery(
      bye2.state,
      normalDelivery(0, { extraType: 'LEG_BYE', extraRuns: 1 }),
      { oversPerInnings: 20 }
    );
    assert.equal(legBye1.ball.isLegal, true);
    assert.equal(legBye1.ball.totalRuns, 1);
    assert.deepEqual(legBye1.state, { runs: 3, wickets: 0, legalBalls: 2 });
  });

  test('completes an over only after 6 legal balls when mixed with wides and no-balls', () => {
    const sequence = [
      normalDelivery(0, { extraType: 'WIDE', extraRuns: 1 }),
      normalDelivery(1),
      normalDelivery(4, { extraType: 'NO_BALL', extraRuns: 1 }),
      normalDelivery(0),
      normalDelivery(0, { extraType: 'BYE', extraRuns: 1 }),
      normalDelivery(0, { extraType: 'WIDE', extraRuns: 2 }),
      normalDelivery(2),
      normalDelivery(0, { extraType: 'LEG_BYE', extraRuns: 1 }),
      normalDelivery(1),
    ];

    let state = { runs: 0, wickets: 0, legalBalls: 0 };
    const results = [];

    for (const delivery of sequence) {
      const res = applyDelivery(state, delivery, { oversPerInnings: 20 });
      results.push(res.ball);
      state = res.state;
    }

    assert.equal(state.legalBalls, 6);
    assert.equal(results[results.length - 1].over, 1);
    assert.equal(results[results.length - 1].ballInOver, 6);

    // Next legal delivery starts over 2
    const nextOverBall = applyDelivery(state, normalDelivery(0), {
      oversPerInnings: 20,
    });
    assert.equal(nextOverBall.ball.over, 2);
    assert.equal(nextOverBall.ball.ballInOver, 1);
  });

  test('formatOvers, calcRunRate, and buildScore work accurately', () => {
    assert.equal(formatOvers(0), '0.0');
    assert.equal(formatOvers(5), '0.5');
    assert.equal(formatOvers(6), '1.0');
    assert.equal(formatOvers(7), '1.1');
    assert.equal(formatOvers(119), '19.5');

    assert.equal(calcRunRate(0, 0), 0);
    assert.equal(calcRunRate(50, 30), 10);
    assert.equal(calcRunRate(7, 4), 10.5);

    assert.deepEqual(buildScore({ runs: 50, wickets: 2, legalBalls: 30 }), {
      runs: 50,
      wickets: 2,
      legalBalls: 30,
      overs: '5.0',
      runRate: 10,
    });
  });

  test('tracks wickets and completes innings at 10 wickets or oversPerInnings*6 legal balls', () => {
    const wicketBall = applyDelivery(
      { runs: 40, wickets: 9, legalBalls: 25 },
      normalDelivery(0, {
        isWicket: true,
        wicketType: 'BOWLED',
        dismissedBatter: 'Batter 10',
      }),
      { oversPerInnings: 20 }
    );
    assert.equal(wicketBall.state.wickets, 10);
    assert.equal(wicketBall.inningsComplete, true);

    assert.throws(
      () =>
        applyDelivery(wicketBall.state, normalDelivery(1), {
          oversPerInnings: 20,
        }),
      DeliveryError
    );

    const lastOverBall = applyDelivery(
      { runs: 12, wickets: 1, legalBalls: 5 },
      normalDelivery(1),
      { oversPerInnings: 1 }
    );
    assert.equal(lastOverBall.state.legalBalls, 6);
    assert.equal(lastOverBall.inningsComplete, true);

    assert.throws(
      () =>
        applyDelivery(lastOverBall.state, normalDelivery(0), {
          oversPerInnings: 1,
        }),
      DeliveryError
    );
  });

  test('validateDelivery rejects invalid deliveries with DeliveryError', () => {
    const invalidCases = [
      normalDelivery(1, { extraType: 'WIDE', extraRuns: 1 }),
      normalDelivery(2, { extraType: 'BYE', extraRuns: 1 }),
      normalDelivery(1, { extraType: 'LEG_BYE', extraRuns: 1 }),
      normalDelivery(0, { extraType: 'NO_BALL', extraRuns: 2 }),
      normalDelivery(7),
      normalDelivery(0, {
        isWicket: true,
        wicketType: null,
        dismissedBatter: 'Batter 1',
      }),
      normalDelivery(0, {
        extraType: 'NO_BALL',
        extraRuns: 1,
        isWicket: true,
        wicketType: 'BOWLED',
        dismissedBatter: 'Batter 1',
      }),
      normalDelivery(-1),
      normalDelivery(0, { extraRuns: -1 }),
      normalDelivery(0, { extraType: 'UNKNOWN' }),
    ];

    for (const invalid of invalidCases) {
      assert.throws(() => validateDelivery(invalid), DeliveryError);
    }
  });
});
