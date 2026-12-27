export const REWARDS = [
  {
    id: 'sharp-eye',
    kind: 'badge',
    title: 'Sharp Eye',
    description: 'Spot-on over reading in the heat of the chase.',
  },
  {
    id: 'over-whisperer',
    kind: 'badge',
    title: 'Over Whisperer',
    description: 'Predicted the exact momentum of a six-ball set.',
  },
  {
    id: 'boundary-prophet',
    kind: 'badge',
    title: 'Boundary Prophet',
    description: 'Called the scoring tempo before a single ball was bowled.',
  },
  {
    id: 'stadium-regular',
    kind: 'badge',
    title: 'Stadium Regular',
    description: 'Showed up early and locked in a winning over read.',
  },
  {
    id: 'tactical-skipper',
    kind: 'title',
    title: 'Tactical Skipper',
    description: 'Fan title awarded for an exact 10-point prediction.',
  },
  {
    id: 'golden-bails',
    kind: 'sticker',
    title: 'Golden Bails Sticker',
    description: 'Collectible digital sticker for match-day brag rights.',
  },
  {
    id: 'powerplay-spark',
    kind: 'sticker',
    title: 'Powerplay Spark Sticker',
    description: 'Collectible spark emblem unlocked on an exact call.',
  },
  {
    id: 'demo-keepsake-code',
    kind: 'sample-code',
    title: 'Sample Keepsake Code',
    description: 'A demo-only collectible code generated for fun.',
  },
];

export function cardKey(prediction) {
  return `${prediction.innings}-${prediction.over}`;
}

export function fnv1aHash(input) {
  const str = String(input ?? '');
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function rewardFor(key) {
  const hash = fnv1aHash(key);
  const base = REWARDS[hash % REWARDS.length];
  if (base.kind !== 'sample-code') {
    return { ...base };
  }

  const suffix = (hash ^ Math.imul(hash >>> 16, 0x9e3779b1)) >>> 0;
  const codePart = suffix.toString(36).toUpperCase().padStart(6, '0').slice(-6);
  return {
    ...base,
    code: `SAMPLE-${codePart}`,
  };
}

export function earnedCards(predictions) {
  if (!Array.isArray(predictions)) {
    return [];
  }

  return predictions
    .filter((p) => p && p.points === 10)
    .map((p) => {
      const key = cardKey(p);
      return {
        key,
        innings: p.innings,
        over: p.over,
        bucket: p.bucket,
        actualBucket: p.actualBucket,
        scoredAt: p.scoredAt ?? null,
        reward: rewardFor(key),
      };
    });
}

function getDefaultStorage() {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadRevealed(userId, storage = getDefaultStorage()) {
  if (!userId || !storage) {
    return new Set();
  }
  try {
    const raw = storage.getItem(`krikbuzz.rewards.${userId}`);
    if (!raw) {
      return new Set();
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(parsed.filter((item) => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function saveRevealed(userId, revealedSet, storage = getDefaultStorage()) {
  if (!userId || !storage) {
    return false;
  }
  try {
    const list = [...revealedSet];
    storage.setItem(`krikbuzz.rewards.${userId}`, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function exactStreak(predictions) {
  if (!Array.isArray(predictions) || predictions.length === 0) {
    return 0;
  }

  const scored = predictions.filter(
    (p) => p && p.points !== null && p.points !== undefined
  );
  if (scored.length === 0) {
    return 0;
  }

  const ordered = [...scored].sort((a, b) => {
    const timeA = a.scoredAt ? Date.parse(a.scoredAt) : NaN;
    const timeB = b.scoredAt ? Date.parse(b.scoredAt) : NaN;
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeB - timeA;
    }
    if ((b.innings ?? 0) !== (a.innings ?? 0)) {
      return (b.innings ?? 0) - (a.innings ?? 0);
    }
    return (b.over ?? 0) - (a.over ?? 0);
  });

  let streak = 0;
  for (const row of ordered) {
    if (row.points === 10) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}
