import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  applyCommentary,
  mergeBalls,
  nextReconnectDelay,
} from './ballStore.js';

describe('ballStore pure helpers', () => {
  test('mergeBalls sorts by seq ascending, deduplicates with incoming winning, and caps to newest', () => {
    const existing = [
      { seq: 3, commentary: 'old-3' },
      { seq: 1, commentary: 'old-1' },
    ];
    const incoming = [
      { seq: 4, commentary: 'new-4' },
      { seq: 3, commentary: 'new-3' },
      { seq: 2, commentary: 'new-2' },
    ];

    const merged = mergeBalls(existing, incoming, 3);

    assert.deepEqual(
      merged.map((b) => b.seq),
      [2, 3, 4]
    );
    assert.equal(merged[1].commentary, 'new-3');
    // Original arrays are not mutated
    assert.equal(existing[0].commentary, 'old-3');
  });

  test('applyCommentary updates only the matching seq and leaves other balls unchanged', () => {
    const b1 = { seq: 1, commentary: 't1', commentarySource: 'template' };
    const b2 = { seq: 2, commentary: 't2', commentarySource: 'template' };
    const balls = [b1, b2];

    const updated = applyCommentary(balls, {
      seq: 2,
      commentary: 'AI line 2',
      source: 'ai',
    });

    assert.equal(updated[0], b1);
    assert.notEqual(updated[1], b2);
    assert.equal(updated[1].commentary, 'AI line 2');
    assert.equal(updated[1].commentarySource, 'ai');
  });

  test('nextReconnectDelay follows exponential sequence capped at 10s with 0..20% jitter', () => {
    const zeroJitter = () => 0;
    assert.equal(nextReconnectDelay(0, zeroJitter), 1000);
    assert.equal(nextReconnectDelay(1, zeroJitter), 2000);
    assert.equal(nextReconnectDelay(2, zeroJitter), 4000);
    assert.equal(nextReconnectDelay(3, zeroJitter), 8000);
    assert.equal(nextReconnectDelay(4, zeroJitter), 10000);
    assert.equal(nextReconnectDelay(9, zeroJitter), 10000);

    const maxJitter = () => 0.999999;
    assert.equal(nextReconnectDelay(0, maxJitter), 1200);
    assert.equal(nextReconnectDelay(4, maxJitter), 12000);
  });
});
