const VALID_EXTRA_TYPES = new Set([
  'NONE',
  'WIDE',
  'NO_BALL',
  'BYE',
  'LEG_BYE',
]);

const VALID_WICKET_TYPES = new Set([
  'BOWLED',
  'CAUGHT',
  'LBW',
  'RUN_OUT',
  'STUMPED',
]);

export class DeliveryError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DeliveryError';
  }
}

export function validateDelivery(delivery) {
  if (!delivery || typeof delivery !== 'object') {
    throw new DeliveryError('Delivery must be an object');
  }

  const {
    runsBatter,
    extraType,
    extraRuns,
    isWicket,
    wicketType,
    dismissedBatter,
  } = delivery;

  if (!VALID_EXTRA_TYPES.has(extraType)) {
    throw new DeliveryError(`Invalid extraType: ${extraType}`);
  }

  if (!Number.isInteger(runsBatter) || runsBatter < 0 || runsBatter > 6) {
    throw new DeliveryError('runsBatter must be an integer from 0 to 6');
  }

  if (!Number.isInteger(extraRuns) || extraRuns < 0) {
    throw new DeliveryError('extraRuns must be an integer >= 0');
  }

  if (extraType === 'NONE' && extraRuns !== 0) {
    throw new DeliveryError('extraRuns must be 0 when extraType is NONE');
  }

  if (extraType === 'WIDE') {
    if (runsBatter !== 0) {
      throw new DeliveryError('runsBatter must be 0 on a WIDE');
    }
    if (extraRuns < 1 || extraRuns > 5) {
      throw new DeliveryError('extraRuns on a WIDE must be 1 to 5');
    }
  }

  if (extraType === 'NO_BALL' && extraRuns !== 1) {
    throw new DeliveryError('extraRuns on a NO_BALL must be exactly 1');
  }

  if (extraType === 'BYE' || extraType === 'LEG_BYE') {
    if (runsBatter !== 0) {
      throw new DeliveryError(`runsBatter must be 0 on a ${extraType}`);
    }
    if (extraRuns < 1 || extraRuns > 4) {
      throw new DeliveryError(`extraRuns on a ${extraType} must be 1 to 4`);
    }
  }

  if (typeof isWicket !== 'boolean') {
    throw new DeliveryError('isWicket must be a boolean');
  }

  if (isWicket) {
    if (!VALID_WICKET_TYPES.has(wicketType)) {
      throw new DeliveryError(`Invalid wicketType: ${wicketType}`);
    }
    if (typeof dismissedBatter !== 'string' || dismissedBatter.trim() === '') {
      throw new DeliveryError(
        'dismissedBatter must be a non-empty string when isWicket is true'
      );
    }
    if (extraType === 'NO_BALL' && wicketType !== 'RUN_OUT') {
      throw new DeliveryError('Only RUN_OUT is allowed on a NO_BALL');
    }
    if (
      extraType === 'WIDE' &&
      wicketType !== 'STUMPED' &&
      wicketType !== 'RUN_OUT'
    ) {
      throw new DeliveryError(
        'Only STUMPED or RUN_OUT is allowed on a WIDE'
      );
    }
  } else {
    if (wicketType !== null && wicketType !== undefined) {
      throw new DeliveryError(
        'wicketType must be null or undefined when isWicket is false'
      );
    }
    if (dismissedBatter !== null && dismissedBatter !== undefined) {
      throw new DeliveryError(
        'dismissedBatter must be null or undefined when isWicket is false'
      );
    }
  }
}

export function formatOvers(legalBalls) {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export function calcRunRate(runs, legalBalls) {
  if (legalBalls === 0) {
    return 0;
  }
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function buildScore(state) {
  const { runs, wickets, legalBalls } = state;
  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calcRunRate(runs, legalBalls),
  };
}

export function applyDelivery(state, delivery, { oversPerInnings }) {
  const { runs, wickets, legalBalls } = state;

  if (wickets >= 10 || legalBalls >= oversPerInnings * 6) {
    throw new DeliveryError('Innings is already complete');
  }

  validateDelivery(delivery);

  const isLegal =
    delivery.extraType !== 'WIDE' && delivery.extraType !== 'NO_BALL';
  const totalRuns = delivery.runsBatter + delivery.extraRuns;
  const over = Math.floor(legalBalls / 6) + 1;
  const legalAfter = legalBalls + (isLegal ? 1 : 0);
  const ballInOver = legalAfter - (over - 1) * 6;

  const inningsRuns = runs + totalRuns;
  const inningsWickets = wickets + (delivery.isWicket ? 1 : 0);
  const inningsLegalBalls = legalAfter;
  const inningsComplete =
    inningsWickets >= 10 || inningsLegalBalls >= oversPerInnings * 6;

  return {
    ball: {
      over,
      ballInOver,
      isLegal,
      totalRuns,
      inningsRuns,
      inningsWickets,
      inningsLegalBalls,
    },
    state: {
      runs: inningsRuns,
      wickets: inningsWickets,
      legalBalls: inningsLegalBalls,
    },
    inningsComplete,
  };
}
