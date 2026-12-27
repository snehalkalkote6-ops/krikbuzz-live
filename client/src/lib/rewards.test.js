import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  REWARDS,
  cardKey,
  earnedCards,
  exactStreak,
  loadRevealed,
  rewardFor,
  saveRevealed,
} from './rewards.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
  };
}

describe('rewards pure helpers', () => {
  test('cardKey formats innings-over and earnedCards filters points === 10', () => {
    assert.equal(cardKey({ innings: 1, over: 4 }), '1-4');

    const cards = earnedCards([
      { innings: 1, over: 1, bucket: '0-5', actualBucket: '0-5', points: 10 },
      { innings: 1, over: 2, bucket: '0-5', actualBucket: '6-10', points: 3 },
      { innings: 1, over: 3, bucket: '11+', actualBucket: null, points: null },
      { innings: 2, over: 1, bucket: '6-10', actualBucket: '6-10', points: 10 },
    ]);

    assert.equal(cards.length, 2);
    assert.deepEqual(
      cards.map((c) => c.key),
      ['1-1', '2-1']
    );
  });

  test('rewardFor is deterministic and covers all 8 rewards across many keys', () => {
    const first = rewardFor('1-7');
    const second = rewardFor('1-7');
    assert.deepEqual(first, second);

    const seenIds = new Set();
    let sampleCodeCount = 0;
    for (let i = 1; i <= 10; i += 1) {
      for (let o = 1; o <= 20; o += 1) {
        const reward = rewardFor(`${i}-${o}`);
        seenIds.add(reward.id);
        if (reward.kind === 'sample-code') {
          sampleCodeCount += 1;
          assert.match(reward.code, /^SAMPLE-[0-9A-Z]{6}$/);
        }
      }
    }

    assert.equal(REWARDS.length, 8);
    assert.equal(seenIds.size, REWARDS.length);
    assert.ok(sampleCodeCount > 0);
  });

  test('loadRevealed and saveRevealed handle valid and failing storage safely', () => {
    const storage = createMemoryStorage();
    assert.equal(loadRevealed('u1', storage).size, 0);

    assert.equal(saveRevealed('u1', new Set(['1-1', '1-4']), storage), true);
    assert.deepEqual([...loadRevealed('u1', storage)], ['1-1', '1-4']);

    const brokenStorage = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('quota');
      },
    };
    assert.equal(loadRevealed('u1', brokenStorage).size, 0);
    assert.equal(saveRevealed('u1', new Set(['1-1']), brokenStorage), false);
  });

  test('exactStreak counts newest consecutive 10-point scored predictions', () => {
    assert.equal(exactStreak([]), 0);
    assert.equal(
      exactStreak([{ innings: 1, over: 1, points: null }]),
      0
    );

    const predictions = [
      { innings: 1, over: 1, points: 10, scoredAt: '2026-01-01T10:01:00Z' },
      { innings: 1, over: 2, points: 3, scoredAt: '2026-01-01T10:02:00Z' },
      { innings: 1, over: 3, points: 10, scoredAt: '2026-01-01T10:03:00Z' },
      { innings: 1, over: 4, points: 10, scoredAt: '2026-01-01T10:04:00Z' },
      { innings: 1, over: 5, points: null, scoredAt: null },
    ];
    assert.equal(exactStreak(predictions), 2);
  });
});
