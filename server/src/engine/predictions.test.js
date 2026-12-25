import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bucketForRuns, pointsFor } from './predictions.js';

describe('prediction bucket and points functions', () => {
  test('bucketForRuns maps run totals into the right buckets', () => {
    assert.equal(bucketForRuns(0), '0-5');
    assert.equal(bucketForRuns(5), '0-5');
    assert.equal(bucketForRuns(6), '6-10');
    assert.equal(bucketForRuns(10), '6-10');
    assert.equal(bucketForRuns(11), '11+');
    assert.equal(bucketForRuns(36), '11+');
  });

  test('bucketForRuns throws on negative or non-integer input', () => {
    assert.throws(() => bucketForRuns(-1));
    assert.throws(() => bucketForRuns(2.5));
    assert.throws(() => bucketForRuns('6'));
    assert.throws(() => bucketForRuns(NaN));
    assert.throws(() => bucketForRuns(null));
  });

  test('pointsFor awards 10 for exact, 3 for adjacent, and 0 for far buckets', () => {
    assert.equal(pointsFor('0-5', '0-5'), 10);
    assert.equal(pointsFor('6-10', '6-10'), 10);
    assert.equal(pointsFor('11+', '11+'), 10);

    assert.equal(pointsFor('6-10', '0-5'), 3);
    assert.equal(pointsFor('6-10', '11+'), 3);
    assert.equal(pointsFor('0-5', '6-10'), 3);
    assert.equal(pointsFor('11+', '6-10'), 3);

    assert.equal(pointsFor('0-5', '11+'), 0);
    assert.equal(pointsFor('11+', '0-5'), 0);
  });
});
