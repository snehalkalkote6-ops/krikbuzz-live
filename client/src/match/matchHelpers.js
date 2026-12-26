export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'];

export function formatDeliveryChip(ball) {
  if (!ball) {
    return { label: '-', ariaLabel: 'No delivery', kind: 'normal' };
  }

  if (ball.isWicket) {
    return { label: 'W', ariaLabel: 'Wicket', kind: 'wicket' };
  }

  if (ball.extraType === 'WIDE') {
    const runs = ball.extraRuns ?? 1;
    return {
      label: `Wd+${runs}`,
      ariaLabel: `Wide, ${runs} ${runs === 1 ? 'run' : 'runs'}`,
      kind: 'extra',
    };
  }

  if (ball.extraType === 'NO_BALL') {
    const batRuns = ball.runsBatter ?? 0;
    if (batRuns > 0) {
      return {
        label: `Nb+${batRuns}`,
        ariaLabel: `No ball plus ${batRuns} ${batRuns === 1 ? 'run' : 'runs'}`,
        kind: 'extra',
      };
    }
    return {
      label: 'Nb+1',
      ariaLabel: 'No ball, 1 run',
      kind: 'extra',
    };
  }

  if (ball.extraType === 'BYE') {
    const runs = ball.extraRuns ?? 1;
    return {
      label: `B+${runs}`,
      ariaLabel: `${runs} ${runs === 1 ? 'bye' : 'byes'}`,
      kind: 'extra',
    };
  }

  if (ball.extraType === 'LEG_BYE') {
    const runs = ball.extraRuns ?? 1;
    return {
      label: `Lb+${runs}`,
      ariaLabel: `${runs} leg ${runs === 1 ? 'bye' : 'byes'}`,
      kind: 'extra',
    };
  }

  const runsBatter = ball.runsBatter ?? 0;
  if (runsBatter === 0) {
    return { label: 'dot', ariaLabel: 'Dot ball', kind: 'normal' };
  }
  if (runsBatter === 4) {
    return { label: '4', ariaLabel: 'Four runs', kind: 'boundary' };
  }
  if (runsBatter === 6) {
    return { label: '6', ariaLabel: 'Six runs', kind: 'boundary' };
  }
  return {
    label: String(runsBatter),
    ariaLabel: `${runsBatter} ${runsBatter === 1 ? 'run' : 'runs'}`,
    kind: 'normal',
  };
}

export function getThisOverBalls(balls) {
  if (!Array.isArray(balls) || balls.length === 0) {
    return [];
  }
  const latest = balls[balls.length - 1];
  return balls
    .filter(
      (ball) =>
        ball.innings === latest.innings && ball.over === latest.over
    )
    .slice(-8);
}

export function getBallTone(ball) {
  if (!ball) {
    return 'normal';
  }
  if (ball.isWicket) {
    return 'wicket';
  }
  const batEligible =
    ball.extraType === 'NONE' || ball.extraType === 'NO_BALL';
  if (batEligible && ball.runsBatter === 6) {
    return 'six';
  }
  if (batEligible && ball.runsBatter === 4) {
    return 'four';
  }
  if (ball.extraType !== 'NONE') {
    return 'extra';
  }
  return 'normal';
}

export function formatTimeAgo(timestampIso, referenceMs) {
  const targetMs = Date.parse(timestampIso);
  if (Number.isNaN(targetMs)) {
    return 'recently';
  }
  const diffSeconds = Math.max(0, Math.floor((referenceMs - targetMs) / 1000));
  if (diffSeconds < 60) {
    return `${diffSeconds} ${diffSeconds === 1 ? 'second' : 'seconds'} ago`;
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes} ${diffMinutes === 1 ? 'minute' : 'minutes'} ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  return `${diffHours} ${diffHours === 1 ? 'hour' : 'hours'} ago`;
}

export function buildAnnouncement(latestBall, allBalls) {
  if (!latestBall) {
    return null;
  }

  if (latestBall.isWicket) {
    const outBatter = latestBall.dismissedBatter || latestBall.batter;
    const runs = latestBall.score?.runs ?? 0;
    const wickets = latestBall.score?.wickets ?? 0;
    return `Wicket. ${outBatter} out. Score ${runs} for ${wickets}`;
  }

  if (latestBall.isLegal && latestBall.ballInOver === 6) {
    const overBalls = Array.isArray(allBalls)
      ? allBalls.filter(
          (b) =>
            b.innings === latestBall.innings && b.over === latestBall.over
        )
      : [latestBall];
    const overRuns = overBalls.reduce(
      (sum, b) =>
        sum + (b.totalRuns ?? (b.runsBatter ?? 0) + (b.extraRuns ?? 0)),
      0
    );
    const unit = overRuns === 1 ? 'run' : 'runs';
    return `Over ${latestBall.over} complete, ${overRuns} ${unit}`;
  }

  return null;
}

export function formatOverScoredNote(overScored) {
  if (!overScored) {
    return null;
  }
  return `Over ${overScored.over} scored: ${overScored.runs} runs -> ${overScored.bucket}`;
}

export function formatAccuracyPercent(accuracy) {
  return `${Math.round((Number(accuracy) || 0) * 100)}%`;
}
