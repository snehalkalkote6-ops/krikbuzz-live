const BOWLER_WICKET_TYPES = new Set(['BOWLED', 'CAUGHT', 'LBW', 'STUMPED']);
const BOWLER_RUN_EXTRAS = new Set(['NONE', 'WIDE', 'NO_BALL']);

export function formatOvers(legalBalls) {
  const safe = Math.max(0, Number.isInteger(legalBalls) ? legalBalls : 0);
  const completed = Math.floor(safe / 6);
  const rem = safe % 6;
  return `${completed}.${rem}`;
}

export function calcRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) {
    return 0;
  }
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

function getInningsNum(ball) {
  return ball.innings ?? ball.inningsNumber ?? 1;
}

function getTotalRuns(ball) {
  return ball.totalRuns ?? (ball.runsBatter ?? 0) + (ball.extraRuns ?? 0);
}

function formatHowOut(ball) {
  const type = String(ball.wicketType || 'out').toUpperCase();
  if (type === 'CAUGHT') {
    return `caught, b ${ball.bowler}`;
  }
  if (type === 'BOWLED') {
    return 'bowled';
  }
  if (type === 'LBW') {
    return `lbw, b ${ball.bowler}`;
  }
  if (type === 'RUN_OUT') {
    return 'run out';
  }
  if (type === 'STUMPED') {
    return `stumped, b ${ball.bowler}`;
  }
  return type.toLowerCase().replace('_', ' ');
}

export function groupOvers(balls, inningsNumber) {
  if (!Array.isArray(balls) || balls.length === 0) {
    return [];
  }

  const sortedAll = [...balls].sort((a, b) => a.seq - b.seq);
  const latestOverall = sortedAll[sortedAll.length - 1];
  const inningsBalls = sortedAll.filter(
    (ball) => getInningsNum(ball) === inningsNumber
  );

  if (inningsBalls.length === 0) {
    return [];
  }

  const byOver = new Map();

  for (const ball of inningsBalls) {
    let group = byOver.get(ball.over);
    if (!group) {
      group = {
        over: ball.over,
        balls: [],
        runs: 0,
        legalBalls: 0,
        wickets: 0,
        bowlerSet: new Set(),
      };
      byOver.set(ball.over, group);
    }

    group.balls.push(ball);
    group.runs += getTotalRuns(ball);
    if (ball.isLegal) {
      group.legalBalls += 1;
    }
    if (ball.isWicket) {
      group.wickets += 1;
    }
    if (ball.bowler) {
      group.bowlerSet.add(ball.bowler);
    }
  }

  return [...byOver.values()]
    .sort((a, b) => b.over - a.over)
    .map((group) => {
      const lastBall = group.balls[group.balls.length - 1];
      const isLatestBallOver =
        getInningsNum(latestOverall) === inningsNumber &&
        latestOverall.over === group.over;
      return {
        over: group.over,
        balls: group.balls,
        runs: group.runs,
        legalBalls: group.legalBalls,
        wickets: group.wickets,
        bowlers: [...group.bowlerSet],
        scoreAfter: {
          runs: lastBall.score?.runs ?? 0,
          wickets: lastBall.score?.wickets ?? 0,
        },
        isLive: isLatestBallOver && group.legalBalls < 6,
      };
    });
}

function ensureBatter(map, name) {
  let entry = map.get(name);
  if (!entry) {
    entry = {
      name,
      runs: 0,
      ballsFaced: 0,
      fours: 0,
      sixes: 0,
      out: false,
      howOut: 'not out',
    };
    map.set(name, entry);
  }
  return entry;
}

function ensureBowler(map, name) {
  let entry = map.get(name);
  if (!entry) {
    entry = {
      name,
      legalBalls: 0,
      maidens: 0,
      runsConceded: 0,
      wickets: 0,
      dots: 0,
    };
    map.set(name, entry);
  }
  return entry;
}

export function buildInningsCard(balls, inningsNumber, oversPerInnings = 20) {
  const inningsBalls = Array.isArray(balls)
    ? balls
        .filter((ball) => getInningsNum(ball) === inningsNumber)
        .sort((a, b) => a.seq - b.seq)
    : [];

  const batterMap = new Map();
  const bowlerMap = new Map();
  const bowlerOverStats = new Map();

  const extras = {
    total: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
  };

  let totalRuns = 0;
  let totalWickets = 0;
  let totalLegalBalls = 0;

  for (const ball of inningsBalls) {
    const deliveryRuns = getTotalRuns(ball);
    const runsBatter = ball.runsBatter ?? 0;
    const extraRuns = ball.extraRuns ?? 0;
    const extraType = ball.extraType ?? 'NONE';

    totalRuns += deliveryRuns;
    if (ball.isWicket) {
      totalWickets += 1;
    }
    if (ball.isLegal) {
      totalLegalBalls += 1;
    }

    extras.total += extraRuns;
    if (extraType === 'WIDE') {
      extras.wides += extraRuns;
    } else if (extraType === 'NO_BALL') {
      extras.noBalls += extraRuns;
    } else if (extraType === 'BYE') {
      extras.byes += extraRuns;
    } else if (extraType === 'LEG_BYE') {
      extras.legByes += extraRuns;
    }

    if (ball.batter) {
      const batter = ensureBatter(batterMap, ball.batter);
      batter.runs += runsBatter;
      if (extraType !== 'WIDE') {
        batter.ballsFaced += 1;
      }
      const batBoundaryEligible =
        extraType === 'NONE' || extraType === 'NO_BALL';
      if (batBoundaryEligible && runsBatter === 4) {
        batter.fours += 1;
      }
      if (batBoundaryEligible && runsBatter === 6) {
        batter.sixes += 1;
      }
    }

    if (ball.isWicket) {
      const dismissedName = ball.dismissedBatter || ball.batter;
      if (dismissedName) {
        const dismissed = ensureBatter(batterMap, dismissedName);
        dismissed.out = true;
        dismissed.howOut = formatHowOut(ball);
      }
    }

    if (ball.bowler) {
      const bowler = ensureBowler(bowlerMap, ball.bowler);
      const chargedRuns = BOWLER_RUN_EXTRAS.has(extraType)
        ? runsBatter + extraRuns
        : 0;

      if (ball.isLegal) {
        bowler.legalBalls += 1;
      }
      bowler.runsConceded += chargedRuns;
      if (ball.isWicket && BOWLER_WICKET_TYPES.has(ball.wicketType)) {
        bowler.wickets += 1;
      }
      if (deliveryRuns === 0) {
        bowler.dots += 1;
      }

      const overKey = `${ball.bowler}::${ball.over}`;
      let overEntry = bowlerOverStats.get(overKey);
      if (!overEntry) {
        overEntry = { bowler: ball.bowler, legalBalls: 0, runsConceded: 0 };
        bowlerOverStats.set(overKey, overEntry);
      }
      if (ball.isLegal) {
        overEntry.legalBalls += 1;
      }
      overEntry.runsConceded += chargedRuns;
    }
  }

  for (const overEntry of bowlerOverStats.values()) {
    if (overEntry.legalBalls >= 6 && overEntry.runsConceded === 0) {
      const bowler = bowlerMap.get(overEntry.bowler);
      if (bowler) {
        bowler.maidens += 1;
      }
    }
  }

  const batters = [...batterMap.values()].map((b) => ({
    ...b,
    strikeRate:
      b.ballsFaced === 0 ? '-' : Math.round((b.runs / b.ballsFaced) * 100),
  }));

  const bowlers = [...bowlerMap.values()].map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: calcRunRate(bw.runsConceded, bw.legalBalls),
  }));

  const batterByName = new Map(batters.map((b) => [b.name, b]));
  const outNames = new Set(batters.filter((b) => b.out).map((b) => b.name));

  let striker = null;
  let nonStriker = null;
  let currentBowler = null;

  if (inningsBalls.length > 0) {
    const latest = inningsBalls[inningsBalls.length - 1];
    const latestDismissed = latest.isWicket
      ? latest.dismissedBatter || latest.batter
      : null;

    const strikerAlive = Boolean(
      latest.batter && latestDismissed !== latest.batter && !outNames.has(latest.batter)
    );
    if (strikerAlive) {
      striker = batterByName.get(latest.batter) ?? null;
    }

    const excludeName = striker ? striker.name : null;
    for (let i = inningsBalls.length - 1; i >= 0; i -= 1) {
      const candidate = inningsBalls[i].batter;
      if (
        candidate &&
        candidate !== excludeName &&
        !outNames.has(candidate) &&
        batterByName.has(candidate)
      ) {
        nonStriker = batterByName.get(candidate);
        break;
      }
    }

    if (latest.bowler) {
      const bw = bowlers.find((item) => item.name === latest.bowler);
      if (bw) {
        currentBowler = {
          name: bw.name,
          figures: `${bw.overs}-${bw.maidens}-${bw.runsConceded}-${bw.wickets}`,
        };
      }
    }
  }

  return {
    inningsNumber,
    oversPerInnings,
    batters,
    bowlers,
    extras,
    total: {
      runs: totalRuns,
      wickets: totalWickets,
      legalBalls: totalLegalBalls,
      overs: formatOvers(totalLegalBalls),
      runRate: calcRunRate(totalRuns, totalLegalBalls),
    },
    atCrease: {
      striker,
      nonStriker,
    },
    currentBowler,
  };
}

export function matchStatusText(match, balls) {
  const safeBalls = Array.isArray(balls) ? balls : [];
  const latest =
    safeBalls.length > 0
      ? [...safeBalls].sort((a, b) => a.seq - b.seq)[safeBalls.length - 1]
      : null;

  const inningsNumber =
    match?.innings?.number ?? (latest ? getInningsNum(latest) : 1);
  const battingTeam =
    match?.innings?.battingTeam || match?.teamA || 'Batting team';
  const oversPerInnings = match?.oversPerInnings ?? 20;

  const currentBalls = safeBalls.filter(
    (ball) => getInningsNum(ball) === inningsNumber
  );

  let runs = match?.score?.runs ?? 0;
  let wickets = match?.score?.wickets ?? 0;
  let legalBalls = match?.score?.legalBalls ?? 0;

  if (currentBalls.length > 0) {
    const lastCurrent = [...currentBalls].sort((a, b) => a.seq - b.seq)[
      currentBalls.length - 1
    ];
    if (lastCurrent.score) {
      runs = lastCurrent.score.runs;
      wickets = lastCurrent.score.wickets;
      legalBalls = lastCurrent.score.legalBalls;
    } else {
      runs = currentBalls.reduce((sum, b) => sum + getTotalRuns(b), 0);
      wickets = currentBalls.filter((b) => b.isWicket).length;
      legalBalls = currentBalls.filter((b) => b.isLegal).length;
    }
  }

  const overs = formatOvers(legalBalls);
  const runRate = calcRunRate(runs, legalBalls);

  if (inningsNumber % 2 === 0) {
    const prevBalls = safeBalls
      .filter((ball) => getInningsNum(ball) === inningsNumber - 1)
      .sort((a, b) => a.seq - b.seq);

    if (prevBalls.length > 0) {
      const prevLast = prevBalls[prevBalls.length - 1];
      const prevTotal =
        prevLast.score?.runs ??
        prevBalls.reduce((sum, b) => sum + getTotalRuns(b), 0);
      const target = prevTotal + 1;
      const runsNeeded = target - runs;

      if (runsNeeded <= 0) {
        return `${battingTeam} have passed the target`;
      }

      const ballsRemaining = Math.max(0, oversPerInnings * 6 - legalBalls);
      const reqRate =
        ballsRemaining > 0
          ? ((runsNeeded * 6) / ballsRemaining).toFixed(2)
          : '0.00';
      const runWord = runsNeeded === 1 ? 'run' : 'runs';
      const ballWord = ballsRemaining === 1 ? 'ball' : 'balls';
      return `${battingTeam} need ${runsNeeded} ${runWord} from ${ballsRemaining} ${ballWord} (required rate ${reqRate})`;
    }
  }

  return `${battingTeam} are ${runs}/${wickets} after ${overs} overs (run rate ${runRate.toFixed(2)})`;
}
