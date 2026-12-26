const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 10000];

export function mergeBalls(existing, incoming, cap = 400) {
  const bySeq = new Map();

  for (const ball of existing) {
    bySeq.set(ball.seq, ball);
  }
  for (const ball of incoming) {
    bySeq.set(ball.seq, ball);
  }

  const sorted = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
  if (sorted.length > cap) {
    return sorted.slice(sorted.length - cap);
  }
  return sorted;
}

export function applyCommentary(balls, { seq, commentary, source }) {
  return balls.map((ball) => {
    if (ball.seq !== seq) {
      return ball;
    }
    return {
      ...ball,
      commentary,
      commentarySource: source,
    };
  });
}

export function nextReconnectDelay(attempt, rng = Math.random) {
  const index = Math.min(Math.max(0, attempt), RECONNECT_DELAYS_MS.length - 1);
  const base = RECONNECT_DELAYS_MS[index];
  const jitter = Math.round(base * 0.2 * rng());
  return base + jitter;
}
