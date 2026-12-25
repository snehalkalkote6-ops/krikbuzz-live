import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { validateDelivery } from '../engine/scoring.js';
import { generateDelivery } from './generator.js';

describe('delivery generator', () => {
  test('generates 5000 valid deliveries with Math.random', () => {
    for (let i = 0; i < 5000; i += 1) {
      const delivery = generateDelivery(Math.random, {
        striker: 'Striker A',
        nonStriker: 'Non-Striker B',
      });
      assert.doesNotThrow(() => validateDelivery(delivery));
    }
  });

  test('produces valid deliveries at rng boundary values 0 and 0.999999', () => {
    const zeroDelivery = generateDelivery(() => 0, {
      striker: 'Striker A',
      nonStriker: 'Non-Striker B',
    });
    assert.doesNotThrow(() => validateDelivery(zeroDelivery));

    const maxDelivery = generateDelivery(() => 0.999999, {
      striker: 'Striker A',
      nonStriker: 'Non-Striker B',
    });
    assert.doesNotThrow(() => validateDelivery(maxDelivery));
  });
});
