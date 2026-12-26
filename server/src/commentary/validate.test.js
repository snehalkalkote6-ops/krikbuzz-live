import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  FORBIDDEN_COMMENTARY_WORDS,
  validateCommentaryLine,
} from './validate.js';

const SAMPLE_BALL = {
  over: 3,
  batter: 'Aarav Sen',
  bowler: 'Zain Malik',
  runsBatter: 4,
  extraType: 'NONE',
  extraRuns: 0,
  totalRuns: 4,
  isWicket: false,
  wicketType: null,
  dismissedBatter: null,
  score: {
    runs: 45,
    wickets: 2,
    legalBalls: 16,
    overs: '2.4',
  },
};

describe('validateCommentaryLine', () => {
  test('accepts valid short commentary lines using only facts in the ball', () => {
    assert.equal(
      validateCommentaryLine(
        'FOUR! Aarav Sen hits 4 off Zain Malik in over 3. Score 45/2 (2.4).',
        SAMPLE_BALL
      ),
      true
    );
  });

  test('rejects invented numbers, non-strings, empty, multi-line, and >140 char lines', () => {
    assert.equal(validateCommentaryLine(null, SAMPLE_BALL), false);
    assert.equal(validateCommentaryLine('   ', SAMPLE_BALL), false);
    assert.equal(
      validateCommentaryLine('Line one\nLine two', SAMPLE_BALL),
      false
    );
    assert.equal(validateCommentaryLine('a'.repeat(141), SAMPLE_BALL), false);
    assert.equal(
      validateCommentaryLine(
        'Aarav Sen hits a 99 mph delivery off Zain Malik.',
        SAMPLE_BALL
      ),
      false
    );
  });

  test('rejects every forbidden invented-detail word (case-insensitive)', () => {
    for (const word of FORBIDDEN_COMMENTARY_WORDS) {
      assert.equal(
        validateCommentaryLine(
          `Aarav Sen plays ${word.toUpperCase()} off Zain Malik.`,
          SAMPLE_BALL
        ),
        false,
        `Expected forbidden word "${word}" to be rejected`
      );
    }

    // Innocent words that share a substring should still pass
    assert.equal(
      validateCommentaryLine(
        'Quick recovery by Zain Malik against Aarav Sen.',
        SAMPLE_BALL
      ),
      true
    );
  });
});
