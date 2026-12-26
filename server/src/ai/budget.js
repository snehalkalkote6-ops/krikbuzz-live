const MINUTE_MS = 60_000;

const laDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function getLosAngelesDate(timestampMs) {
  return laDateFormatter.format(new Date(timestampMs));
}

export function createBudget({ rpm, daily, now = Date.now }) {
  let currentDay = getLosAngelesDate(now());
  let dailyTotal = 0;
  let recentRequests = [];

  const commentaryRpmLimit = Math.floor(rpm * 0.6);
  // Reserve the last 30% of the daily quota for moderation and ask
  const commentaryDailyLimit = Math.floor(daily * 0.7);

  function syncClock(currentTime) {
    const day = getLosAngelesDate(currentTime);
    if (day !== currentDay) {
      currentDay = day;
      dailyTotal = 0;
    }

    const cutoff = currentTime - MINUTE_MS;
    recentRequests = recentRequests.filter((entry) => entry.ts > cutoff);
  }

  function tryAcquire(kind) {
    if (kind !== 'commentary' && kind !== 'moderation' && kind !== 'ask') {
      return false;
    }

    const currentTime = now();
    syncClock(currentTime);

    if (recentRequests.length >= rpm) {
      return false;
    }

    if (dailyTotal >= daily) {
      return false;
    }

    if (kind === 'commentary') {
      const commentaryLastMinute = recentRequests.filter(
        (entry) => entry.kind === 'commentary'
      ).length;

      if (commentaryLastMinute >= commentaryRpmLimit) {
        return false;
      }

      if (dailyTotal >= commentaryDailyLimit) {
        return false;
      }
    }

    recentRequests.push({ ts: currentTime, kind });
    dailyTotal += 1;
    return true;
  }

  function snapshot() {
    const currentTime = now();
    syncClock(currentTime);

    const commentaryLastMinute = recentRequests.filter(
      (entry) => entry.kind === 'commentary'
    ).length;

    return {
      day: currentDay,
      rpm,
      daily,
      usedLastMinute: recentRequests.length,
      commentaryLastMinute,
      commentaryRpmLimit,
      dailyTotal,
      commentaryDailyLimit,
    };
  }

  return { tryAcquire, snapshot };
}
