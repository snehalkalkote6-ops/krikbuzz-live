import { broadcaster } from './broadcaster.js';

export function createActivityTracker({
  hub,
  getHub,
  now = Date.now,
  windowMs = 120000,
} = {}) {
  const lastTouchByMatch = new Map();

  function touch(matchId) {
    lastTouchByMatch.set(matchId, now());
  }

  function isActive(matchId) {
    const resolvedHub = typeof getHub === 'function' ? getHub() : hub;
    if (resolvedHub && resolvedHub.clientCount(matchId) > 0) {
      return true;
    }

    const touchedAt = lastTouchByMatch.get(matchId);
    if (touchedAt === undefined) {
      return false;
    }
    return now() - touchedAt <= windowMs;
  }

  return { touch, isActive };
}

export const activity = createActivityTracker({
  getHub: () => broadcaster.hub,
});
