export const BUCKETS = ['0-5', '6-10', '11+'];

export function bucketForRuns(runs) {
  if (!Number.isInteger(runs) || runs < 0) {
    throw new Error('Runs must be a non-negative integer');
  }

  if (runs <= 5) {
    return '0-5';
  }
  if (runs <= 10) {
    return '6-10';
  }
  return '11+';
}

export function pointsFor(predicted, actual) {
  const predictedIndex = BUCKETS.indexOf(predicted);
  const actualIndex = BUCKETS.indexOf(actual);

  if (predictedIndex === -1 || actualIndex === -1) {
    throw new Error('Invalid prediction bucket');
  }

  if (predictedIndex === actualIndex) {
    return 10;
  }
  if (Math.abs(predictedIndex - actualIndex) === 1) {
    return 3;
  }
  return 0;
}
