import { calcRunRate, formatOvers } from '../engine/scoring.js';

const BOWLER_WICKET_TYPES = new Set(['BOWLED', 'CAUGHT', 'LBW', 'STUMPED']);
const BOWLER_RUN_EXTRAS = new Set(['NONE', 'WIDE', 'NO_BALL']);

function formatBallOutcome(ball) {
  if (ball.isWicket) {
    const label = String(ball.wicketType || 'out')
      .toLowerCase()
      .replace('_', ' ');
    return `wicket (${label})`;
  }
  if (ball.extraType === 'WIDE') {
    return `wide +${ball.extraRuns}`;
  }
  if (ball.extraType === 'NO_BALL') {
    return `no-ball +${ball.runsBatter + ball.extraRuns}`;
  }
  if (ball.extraType === 'BYE') {
    return `bye +${ball.extraRuns}`;
  }
  if (ball.extraType === 'LEG_BYE') {
    return `leg-bye +${ball.extraRuns}`;
  }
  if (ball.runsBatter === 4) {
    return 'FOUR';
  }
  if (ball.runsBatter === 6) {
    return 'SIX';
  }
  if (ball.runsBatter === 0) {
    return 'dot';
  }
  return ball.runsBatter === 1 ? '1 run' : `${ball.runsBatter} runs`;
}

function computeLastCompletedOverRuns(inningsRow, inningsBalls) {
  const byOver = new Map();
  let maxOver = 0;

  for (const ball of inningsBalls) {
    maxOver = Math.max(maxOver, ball.over);
    let entry = byOver.get(ball.over);
    if (!entry) {
      entry = { runs: 0, legalBalls: 0 };
      byOver.set(ball.over, entry);
    }
    entry.runs += ball.runsBatter + ball.extraRuns;
    if (ball.isLegal) {
      entry.legalBalls += 1;
    }
  }

  const oversDesc = [...byOver.keys()].sort((a, b) => b - a);
  for (const overNum of oversDesc) {
    const stats = byOver.get(overNum);
    const isCompleted =
      stats.legalBalls >= 6 ||
      overNum < maxOver ||
      inningsRow.status === 'COMPLETED';
    if (isCompleted) {
      return stats.runs;
    }
  }

  return null;
}

function buildInningsFacts(
  inningsRow,
  inningsBalls,
  { oversPerInnings, previousInningsRuns }
) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;

  const extras = {
    total: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
  };

  const batterStats = new Map();
  const bowlerStats = new Map();
  let lastWicketBall = null;

  for (const ball of inningsBalls) {
    const deliveryRuns = ball.runsBatter + ball.extraRuns;
    runs += deliveryRuns;
    if (ball.isWicket) {
      wickets += 1;
      lastWicketBall = ball;
    }
    if (ball.isLegal) {
      legalBalls += 1;
    }

    const isBatBoundaryEligible =
      ball.extraType === 'NONE' || ball.extraType === 'NO_BALL';
    if (isBatBoundaryEligible && ball.runsBatter === 4) {
      fours += 1;
    }
    if (isBatBoundaryEligible && ball.runsBatter === 6) {
      sixes += 1;
    }

    extras.total += ball.extraRuns;
    if (ball.extraType === 'WIDE') {
      extras.wides += ball.extraRuns;
    } else if (ball.extraType === 'NO_BALL') {
      extras.noBalls += ball.extraRuns;
    } else if (ball.extraType === 'BYE') {
      extras.byes += ball.extraRuns;
    } else if (ball.extraType === 'LEG_BYE') {
      extras.legByes += ball.extraRuns;
    }

    // Batting stats for striker
    let batter = batterStats.get(ball.batter);
    if (!batter) {
      batter = { name: ball.batter, runs: 0, ballsFaced: 0, fours: 0, sixes: 0 };
      batterStats.set(ball.batter, batter);
    }
    batter.runs += ball.runsBatter;
    if (ball.extraType !== 'WIDE') {
      batter.ballsFaced += 1;
    }
    if (isBatBoundaryEligible && ball.runsBatter === 4) {
      batter.fours += 1;
    }
    if (isBatBoundaryEligible && ball.runsBatter === 6) {
      batter.sixes += 1;
    }

    // Bowling stats
    let bowler = bowlerStats.get(ball.bowler);
    if (!bowler) {
      bowler = {
        name: ball.bowler,
        wickets: 0,
        runsConceded: 0,
        legalBalls: 0,
      };
      bowlerStats.set(ball.bowler, bowler);
    }
    if (BOWLER_RUN_EXTRAS.has(ball.extraType)) {
      bowler.runsConceded += deliveryRuns;
    }
    if (ball.isWicket && BOWLER_WICKET_TYPES.has(ball.wicketType)) {
      bowler.wickets += 1;
    }
    if (ball.isLegal) {
      bowler.legalBalls += 1;
    }
  }

  const topBatters = [...batterStats.values()]
    .sort((a, b) => {
      if (b.runs !== a.runs) {
        return b.runs - a.runs;
      }
      if (a.ballsFaced !== b.ballsFaced) {
        return a.ballsFaced - b.ballsFaced;
      }
      return a.name.localeCompare(b.name);
    })
    .slice(0, 3);

  const topBowlers = [...bowlerStats.values()]
    .sort((a, b) => {
      if (b.wickets !== a.wickets) {
        return b.wickets - a.wickets;
      }
      if (a.runsConceded !== b.runsConceded) {
        return a.runsConceded - b.runsConceded;
      }
      return a.name.localeCompare(b.name);
    })
    .slice(0, 3)
    .map((bowler) => ({
      name: bowler.name,
      wickets: bowler.wickets,
      runsConceded: bowler.runsConceded,
      overs: formatOvers(bowler.legalBalls),
    }));

  const lastWicket = lastWicketBall
    ? {
        batter: lastWicketBall.dismissedBatter || lastWicketBall.batter,
        wicketType: lastWicketBall.wicketType,
        bowler: lastWicketBall.bowler,
        scoreAtFall: `${lastWicketBall.inningsRuns}/${lastWicketBall.inningsWickets}`,
        over: lastWicketBall.over,
      }
    : null;

  const lastSixBalls = inningsBalls.slice(-6).map((ball) => ({
    over: ball.over,
    ballInOver: ball.ballInOver,
    batter: ball.batter,
    bowler: ball.bowler,
    outcome: formatBallOutcome(ball),
  }));

  const facts = {
    number: inningsRow.number,
    battingTeam: inningsRow.battingTeam,
    bowlingTeam: inningsRow.bowlingTeam,
    status: inningsRow.status,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calcRunRate(runs, legalBalls),
    topBatters,
    topBowlers,
    extras,
    fours,
    sixes,
    lastWicket,
    lastOverRuns: computeLastCompletedOverRuns(inningsRow, inningsBalls),
    lastSixBalls,
  };

  if (
    inningsRow.number > 1 &&
    inningsRow.number % 2 === 0 &&
    previousInningsRuns !== null
  ) {
    const target = previousInningsRuns + 1;
    const runsRequired = Math.max(target - runs, 0);
    const ballsRemaining = Math.max(oversPerInnings * 6 - legalBalls, 0);
    const requiredRunRate =
      ballsRemaining === 0
        ? null
        : Number(((runsRequired * 6) / ballsRemaining).toFixed(2));

    facts.target = target;
    facts.runsRequired = runsRequired;
    facts.ballsRemaining = ballsRemaining;
    facts.requiredRunRate = requiredRunRate;
  }

  return facts;
}

export async function buildFactPack(prisma, matchId) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    return null;
  }

  const [inningsRows, balls] = await Promise.all([
    prisma.innings.findMany({
      where: { matchId },
      orderBy: { number: 'asc' },
    }),
    prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: 'asc' },
    }),
  ]);

  const matchSummary = {
    id: match.id,
    title: match.title,
    teamA: match.teamA,
    teamB: match.teamB,
    oversPerInnings: match.oversPerInnings,
    status: match.status,
    isSimulated: match.isSimulated,
    note: match.isSimulated ? 'Simulated demo match' : null,
  };

  if (balls.length === 0) {
    return {
      match: matchSummary,
      ballsStored: 0,
      current: null,
      previous: null,
    };
  }

  const ballsByInnings = new Map();
  for (const ball of balls) {
    let list = ballsByInnings.get(ball.inningsNumber);
    if (!list) {
      list = [];
      ballsByInnings.set(ball.inningsNumber, list);
    }
    list.push(ball);
  }

  const inningsWithBalls = inningsRows.filter(
    (row) => (ballsByInnings.get(row.number)?.length ?? 0) > 0
  );

  const builtInnings = [];
  for (const row of inningsWithBalls) {
    const prev =
      builtInnings.length > 0
        ? builtInnings[builtInnings.length - 1]
        : null;
    const facts = buildInningsFacts(row, ballsByInnings.get(row.number), {
      oversPerInnings: match.oversPerInnings,
      previousInningsRuns: prev ? prev.runs : null,
    });
    builtInnings.push(facts);
  }

  const current =
    builtInnings.length > 0 ? builtInnings[builtInnings.length - 1] : null;
  const previous =
    builtInnings.length > 1 ? builtInnings[builtInnings.length - 2] : null;

  return {
    match: matchSummary,
    ballsStored: balls.length,
    current,
    previous,
  };
}

export function collectNumbers(pack) {
  const numbers = new Set();

  function visit(value) {
    if (typeof value === 'number') {
      if (Number.isFinite(value)) {
        numbers.add(String(value));
      }
      return;
    }

    if (typeof value === 'string') {
      const matches = value.match(/\d+(?:\.\d+)?/g);
      if (matches) {
        for (const token of matches) {
          numbers.add(token);
        }
      }
      return;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        visit(item);
      }
      return;
    }

    if (value && typeof value === 'object') {
      for (const propValue of Object.values(value)) {
        visit(propValue);
      }
    }
  }

  visit(pack);
  return numbers;
}
