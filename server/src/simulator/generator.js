function pickWeighted(rng, options) {
  const total = options.reduce((sum, item) => sum + item.weight, 0);
  let roll = rng() * total;
  for (const item of options) {
    roll -= item.weight;
    if (roll < 0) {
      return item.value;
    }
  }
  return options[options.length - 1].value;
}

const EXTRA_TYPE_WEIGHTS = [
  { value: 'WIDE', weight: 4 },
  { value: 'NO_BALL', weight: 2 },
  { value: 'BYE', weight: 1 },
  { value: 'LEG_BYE', weight: 2 },
  { value: 'NONE', weight: 91 },
];

const NONE_OUTCOME_WEIGHTS = [
  { value: 0, weight: 34 },
  { value: 1, weight: 26 },
  { value: 2, weight: 8 },
  { value: 3, weight: 1 },
  { value: 4, weight: 11 },
  { value: 6, weight: 6 },
  { value: 'WICKET', weight: 5 },
];

const WICKET_TYPE_WEIGHTS = [
  { value: 'BOWLED', weight: 25 },
  { value: 'CAUGHT', weight: 45 },
  { value: 'LBW', weight: 15 },
  { value: 'RUN_OUT', weight: 10 },
  { value: 'STUMPED', weight: 5 },
];

const WIDE_EXTRA_WEIGHTS = [
  { value: 1, weight: 85 },
  { value: 2, weight: 10 },
  { value: 5, weight: 5 },
];

const NO_BALL_BATTER_RUNS_WEIGHTS = [
  { value: 0, weight: 40 },
  { value: 1, weight: 30 },
  { value: 2, weight: 10 },
  { value: 4, weight: 15 },
  { value: 6, weight: 5 },
];

const BYE_EXTRA_WEIGHTS = [
  { value: 1, weight: 70 },
  { value: 2, weight: 20 },
  { value: 4, weight: 10 },
];

export function generateDelivery(rng = Math.random, { striker, nonStriker }) {
  const extraType = pickWeighted(rng, EXTRA_TYPE_WEIGHTS);

  if (extraType === 'WIDE') {
    return {
      runsBatter: 0,
      extraType: 'WIDE',
      extraRuns: pickWeighted(rng, WIDE_EXTRA_WEIGHTS),
      isWicket: false,
      wicketType: null,
      dismissedBatter: null,
    };
  }

  if (extraType === 'NO_BALL') {
    const runsBatter = pickWeighted(rng, NO_BALL_BATTER_RUNS_WEIGHTS);
    const isWicket = rng() < 0.03;
    return {
      runsBatter,
      extraType: 'NO_BALL',
      extraRuns: 1,
      isWicket,
      wicketType: isWicket ? 'RUN_OUT' : null,
      dismissedBatter: isWicket
        ? rng() < 0.5
          ? striker
          : nonStriker
        : null,
    };
  }

  if (extraType === 'BYE' || extraType === 'LEG_BYE') {
    return {
      runsBatter: 0,
      extraType,
      extraRuns: pickWeighted(rng, BYE_EXTRA_WEIGHTS),
      isWicket: false,
      wicketType: null,
      dismissedBatter: null,
    };
  }

  // NONE (normal legal delivery)
  const outcome = pickWeighted(rng, NONE_OUTCOME_WEIGHTS);
  if (outcome === 'WICKET') {
    const wicketType = pickWeighted(rng, WICKET_TYPE_WEIGHTS);
    const dismissedBatter =
      wicketType === 'RUN_OUT' && rng() >= 0.5 ? nonStriker : striker;

    return {
      runsBatter: 0,
      extraType: 'NONE',
      extraRuns: 0,
      isWicket: true,
      wicketType,
      dismissedBatter,
    };
  }

  return {
    runsBatter: outcome,
    extraType: 'NONE',
    extraRuns: 0,
    isWicket: false,
    wicketType: null,
    dismissedBatter: null,
  };
}
