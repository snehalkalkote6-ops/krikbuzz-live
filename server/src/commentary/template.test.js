import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { templateCommentary } from './template.js';
import { validateCommentaryLine } from './validate.js';

function makeBall(overrides = {}) {
  const runsBatter = overrides.runsBatter ?? 0;
  const extraRuns = overrides.extraRuns ?? 0;
  return {
    over: 3,
    batter: 'Aarav Sen',
    bowler: 'Zain Malik',
    runsBatter,
    extraType: 'NONE',
    extraRuns,
    totalRuns: runsBatter + extraRuns,
    isWicket: false,
    wicketType: null,
    dismissedBatter: null,
    score: {
      runs: 45,
      wickets: 3,
      legalBalls: 16,
      overs: '2.4',
    },
    ...overrides,
  };
}

describe('templateCommentary', () => {
  const cases = [
    ['dot ball (0)', makeBall({ runsBatter: 0 })],
    ['1 run', makeBall({ runsBatter: 1 })],
    ['2 runs', makeBall({ runsBatter: 2 })],
    ['3 runs', makeBall({ runsBatter: 3 })],
    ['4 runs', makeBall({ runsBatter: 4 })],
    ['5 runs', makeBall({ runsBatter: 5 })],
    ['6 runs', makeBall({ runsBatter: 6 })],
    ['wide (+1)', makeBall({ extraType: 'WIDE', extraRuns: 1 })],
    ['wide boundary (+5)', makeBall({ extraType: 'WIDE', extraRuns: 5 })],
    ['no-ball (0 bat)', makeBall({ extraType: 'NO_BALL', extraRuns: 1 })],
    [
      'no-ball (4 bat)',
      makeBall({ extraType: 'NO_BALL', extraRuns: 1, runsBatter: 4 }),
    ],
    ['bye', makeBall({ extraType: 'BYE', extraRuns: 2 })],
    ['leg-bye', makeBall({ extraType: 'LEG_BYE', extraRuns: 1 })],
    [
      'wicket BOWLED',
      makeBall({
        isWicket: true,
        wicketType: 'BOWLED',
        dismissedBatter: 'Aarav Sen',
      }),
    ],
    [
      'wicket CAUGHT',
      makeBall({
        isWicket: true,
        wicketType: 'CAUGHT',
        dismissedBatter: 'Aarav Sen',
      }),
    ],
    [
      'wicket LBW',
      makeBall({
        isWicket: true,
        wicketType: 'LBW',
        dismissedBatter: 'Aarav Sen',
      }),
    ],
    [
      'wicket RUN_OUT',
      makeBall({
        isWicket: true,
        wicketType: 'RUN_OUT',
        dismissedBatter: 'Rohan Kulkarni',
      }),
    ],
    [
      'wicket STUMPED',
      makeBall({
        isWicket: true,
        wicketType: 'STUMPED',
        dismissedBatter: 'Aarav Sen',
      }),
    ],
  ];

  for (const [label, ball] of cases) {
    test(`produces a valid single line <= 140 chars for ${label}`, () => {
      const line = templateCommentary(ball);
      assert.equal(typeof line, 'string');
      assert.ok(line.length > 0 && line.length <= 140);
      assert.equal(/[\r\n]/.test(line), false);
      assert.equal(validateCommentaryLine(line, ball), true, line);
    });
  }

  test('uses singular nouns for 1 run, 1 extra, and 1 bye/leg-bye', () => {
    assert.match(templateCommentary(makeBall({ runsBatter: 1 })), /\b1 run\b/);
    assert.doesNotMatch(
      templateCommentary(makeBall({ runsBatter: 1 })),
      /\b1 runs\b/
    );
    assert.match(
      templateCommentary(makeBall({ extraType: 'WIDE', extraRuns: 1 })),
      /\b1 extra\b/
    );
    assert.match(
      templateCommentary(makeBall({ extraType: 'LEG_BYE', extraRuns: 1 })),
      /\b1 leg bye\b/
    );
    assert.match(
      templateCommentary(makeBall({ extraType: 'BYE', extraRuns: 1 })),
      /\b1 bye\b/
    );
    assert.match(
      templateCommentary(
        makeBall({
          isWicket: true,
          wicketType: 'RUN_OUT',
          extraType: 'NO_BALL',
          extraRuns: 1,
          runsBatter: 1,
          dismissedBatter: 'Aarav Sen',
        })
      ),
      /\b1 run!/
    );
  });
});
