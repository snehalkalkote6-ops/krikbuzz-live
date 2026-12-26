export function createSlidingWindowLimiter({
  max,
  windowMs,
  now = Date.now,
}) {
  const hitsByKey = new Map();

  function prune() {
    const cutoff = now() - windowMs;
    for (const [key, timestamps] of hitsByKey.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) {
        hitsByKey.delete(key);
      } else {
        hitsByKey.set(key, recent);
      }
    }
  }

  const cleanupTimer = setInterval(prune, Math.max(windowMs, 30_000));
  cleanupTimer.unref?.();

  function check(key) {
    const currentTime = now();
    const cutoff = currentTime - windowMs;
    const existing = hitsByKey.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= max) {
      hitsByKey.set(key, recent);
      const retryAfterMs = Math.max(1, recent[0] + windowMs - currentTime);
      return { allowed: false, retryAfterMs };
    }

    return { allowed: true, retryAfterMs: 0 };
  }

  function hit(key) {
    const currentTime = now();
    const cutoff = currentTime - windowMs;
    const existing = hitsByKey.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= max) {
      hitsByKey.set(key, recent);
      const retryAfterMs = Math.max(1, recent[0] + windowMs - currentTime);
      return { allowed: false, retryAfterMs };
    }

    recent.push(currentTime);
    hitsByKey.set(key, recent);
    return { allowed: true, retryAfterMs: 0 };
  }

  return { check, hit };
}
