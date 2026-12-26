import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createBudget } from './budget.js';

describe('AI rate and daily budget', () => {
  test('enforces total RPM cap and commentary 60% RPM share cap', () => {
    // 2026-06-15T18:00:00Z is 11:00 AM in America/Los_Angeles
    let nowMs = Date.parse('2026-06-15T18:00:00Z');
    const budget = createBudget({ rpm: 5, daily: 100, now: () => nowMs });

    // floor(5 * 0.6) = 3 commentary requests allowed per minute
    assert.equal(budget.tryAcquire('commentary'), true);
    assert.equal(budget.tryAcquire('commentary'), true);
    assert.equal(budget.tryAcquire('commentary'), true);
    assert.equal(budget.tryAcquire('commentary'), false);

    // moderation and ask can still use the remaining 2 RPM slots
    assert.equal(budget.tryAcquire('moderation'), true);
    assert.equal(budget.tryAcquire('ask'), true);
    assert.equal(budget.tryAcquire('ask'), false);

    // Advance 61 seconds: RPM window clears
    nowMs += 61_000;
    assert.equal(budget.tryAcquire('commentary'), true);
  });

  test('enforces daily cap with 30% reserved for moderation and ask', () => {
    let nowMs = Date.parse('2026-06-15T18:00:00Z');
    const budget = createBudget({ rpm: 50, daily: 10, now: () => nowMs });

    // floor(10 * 0.7) = 7 commentary requests max, reserving 3 for moderation/ask
    for (let i = 0; i < 7; i += 1) {
      assert.equal(budget.tryAcquire('commentary'), true);
    }
    assert.equal(budget.tryAcquire('commentary'), false);

    assert.equal(budget.tryAcquire('moderation'), true);
    assert.equal(budget.tryAcquire('ask'), true);
    assert.equal(budget.tryAcquire('moderation'), true);

    // Daily total is now 10/10 -> all kinds rejected
    assert.equal(budget.tryAcquire('ask'), false);
    assert.equal(budget.tryAcquire('moderation'), false);
  });

  test('resets daily counter when America/Los_Angeles calendar date changes', () => {
    // 2026-06-15T06:59:00Z is 2026-06-14 23:59 PDT (America/Los_Angeles)
    let nowMs = Date.parse('2026-06-15T06:59:00Z');
    const budget = createBudget({ rpm: 50, daily: 3, now: () => nowMs });

    assert.equal(budget.tryAcquire('ask'), true);
    assert.equal(budget.tryAcquire('ask'), true);
    assert.equal(budget.tryAcquire('ask'), true);
    assert.equal(budget.tryAcquire('ask'), false);

    // Advance 2 minutes -> 2026-06-15 00:01 PDT (new LA calendar day)
    nowMs += 2 * 60_000;
    assert.equal(budget.tryAcquire('ask'), true);
    assert.equal(budget.snapshot().day, '2026-06-15');
  });
});
