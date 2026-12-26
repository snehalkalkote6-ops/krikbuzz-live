export function summarizeBalls(balls) {
  if (!Array.isArray(balls) || balls.length === 0) {
    return {
      count: 0,
      firstSeq: null,
      lastSeq: null,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      fours: 0,
      sixes: 0,
      extras: 0,
      toScore: null,
      keyMoments: [],
    };
  }

  const sorted = [...balls].sort((a, b) => a.seq - b.seq);

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;
  let extras = 0;
  const moments = [];

  for (const ball of sorted) {
    const ballRuns = ball.totalRuns ?? ball.runsBatter + ball.extraRuns;
    runs += ballRuns;
    extras += ball.extraRuns ?? 0;

    if (ball.isWicket) {
      wickets += 1;
    }
    if (ball.isLegal) {
      legalBalls += 1;
    }

    const batEligible =
      ball.extraType === 'NONE' || ball.extraType === 'NO_BALL';
    const isFour = batEligible && ball.runsBatter === 4;
    const isSix = batEligible && ball.runsBatter === 6;

    if (isFour) {
      fours += 1;
    }
    if (isSix) {
      sixes += 1;
    }

    if (ball.isWicket || isSix) {
      moments.push({ seq: ball.seq, text: ball.commentary });
    }
  }

  const lastBall = sorted[sorted.length - 1];

  return {
    count: sorted.length,
    firstSeq: sorted[0].seq,
    lastSeq: lastBall.seq,
    runs,
    wickets,
    legalBalls,
    fours,
    sixes,
    extras,
    toScore: lastBall.score ?? null,
    keyMoments: moments.slice(-3).reverse(),
  };
}

export function buildCatchUp(balls, windowSeconds) {
  if (!Array.isArray(balls) || balls.length === 0) {
    return null;
  }

  const latestMs = Math.max(...balls.map((ball) => Date.parse(ball.createdAt)));
  const cutoffMs = latestMs - windowSeconds * 1000;
  const inWindow = balls.filter(
    (ball) => Date.parse(ball.createdAt) >= cutoffMs
  );

  return {
    ...summarizeBalls(inWindow),
    windowSeconds,
  };
}

export function describeSummary(summary) {
  if (!summary || summary.count === 0) {
    return 'No balls in this window.';
  }

  const runWord = summary.runs === 1 ? 'run' : 'runs';
  const wicketWord = summary.wickets === 1 ? 'wicket' : 'wickets';
  const ballWord = summary.count === 1 ? 'ball' : 'balls';
  const fourWord = summary.fours === 1 ? 'four' : 'fours';
  const sixWord = summary.sixes === 1 ? 'six' : 'sixes';

  const firstSentence = `In this window: ${summary.runs} ${runWord} and ${summary.wickets} ${wicketWord} from ${summary.count} ${ballWord}, with ${summary.fours} ${fourWord} and ${summary.sixes} ${sixWord}.`;

  if (!summary.toScore) {
    return firstSentence;
  }

  return `${firstSentence} Score now ${summary.toScore.runs}/${summary.toScore.wickets} after ${summary.toScore.overs} overs.`;
}
