import { applyDelivery, formatOvers } from '../engine/scoring.js';
import { toPublicBall } from '../serializers/ball.js';
import { generateDelivery } from './generator.js';
import { getLineup } from './teams.js';

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function buildCommentary(delivery, batter, bowler, ballResult) {
  if (delivery.isWicket) {
    return `WICKET! ${delivery.dismissedBatter} (${delivery.wicketType.toLowerCase().replace('_', ' ')}) off ${bowler}.`;
  }
  if (delivery.extraType === 'WIDE') {
    return `${bowler} bowls a wide (${delivery.extraRuns} extra).`;
  }
  if (delivery.extraType === 'NO_BALL') {
    return `No ball from ${bowler}! ${batter} adds ${delivery.runsBatter} off the bat.`;
  }
  if (delivery.extraType === 'BYE' || delivery.extraType === 'LEG_BYE') {
    const label = delivery.extraType === 'BYE' ? 'bye' : 'leg bye';
    return `${delivery.extraRuns} ${label} taken off ${bowler}.`;
  }
  if (ballResult.totalRuns === 6) {
    return `SIX! ${batter} clears the ropes off ${bowler}.`;
  }
  if (ballResult.totalRuns === 4) {
    return `FOUR! ${batter} finds the boundary off ${bowler}.`;
  }
  if (ballResult.totalRuns === 0) {
    return `Dot ball by ${bowler} to ${batter}.`;
  }
  return `${batter} scores ${ballResult.totalRuns} run${ballResult.totalRuns > 1 ? 's' : ''} off ${bowler}.`;
}

function runsCrossed(delivery) {
  if (delivery.extraType === 'NONE' || delivery.extraType === 'NO_BALL') {
    return delivery.runsBatter;
  }
  if (delivery.extraType === 'BYE' || delivery.extraType === 'LEG_BYE') {
    return delivery.extraRuns;
  }
  return delivery.extraRuns - 1;
}

export function createMatchSimulator({
  prisma,
  ballBus,
  rng = Math.random,
  intervalMs = Number(process.env.SIM_INTERVAL_MS) || 2500,
}) {
  // Single promise queue guarantees sequential ball writes and gap-free seq numbers
  let queue = Promise.resolve();
  const strikeByMatch = new Map();
  let timer = null;
  let running = false;

  function enqueue(task) {
    const next = queue.then(task, task);
    queue = next.catch(() => {});
    return next;
  }

  async function ensureActiveInnings(match) {
    const latest = await prisma.innings.findFirst({
      where: { matchId: match.id },
      orderBy: { number: 'desc' },
    });

    if (latest && latest.status !== 'COMPLETED') {
      return latest;
    }

    const nextNumber = latest ? latest.number + 1 : 1;
    const battingTeam = nextNumber % 2 === 1 ? match.teamA : match.teamB;
    const bowlingTeam = battingTeam === match.teamA ? match.teamB : match.teamA;

    const created = await prisma.innings.create({
      data: {
        matchId: match.id,
        number: nextNumber,
        battingTeam,
        bowlingTeam,
      },
    });

    console.log(
      `Match ${match.id}: Innings ${nextNumber} started (${battingTeam} vs ${bowlingTeam})`
    );

    return created;
  }

  function getStrikeState(matchId, innings, battingLineup) {
    const existing = strikeByMatch.get(matchId);
    if (
      existing &&
      existing.inningsNumber === innings.number &&
      existing.wickets === innings.wickets &&
      existing.legalBalls === innings.legalBalls
    ) {
      return existing;
    }

    const w = innings.wickets;
    const initial = {
      inningsNumber: innings.number,
      wickets: w,
      legalBalls: innings.legalBalls,
      striker: battingLineup[w],
      nonStriker: battingLineup[w + 1],
    };
    strikeByMatch.set(matchId, initial);
    return initial;
  }

  function generateBalls(matchId, count = 1) {
    return enqueue(async () => {
      if (!Number.isInteger(count) || count < 1) {
        throw createHttpError(400, 'Ball count must be a positive integer');
      }

      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (!match) {
        throw createHttpError(404, 'Match not found');
      }
      if (!match.isSimulated) {
        throw createHttpError(400, 'Match is not simulated');
      }

      let firstSeq = null;
      let lastSeq = null;

      for (let i = 0; i < count; i += 1) {
        const innings = await ensureActiveInnings(match);
        const battingLineup = getLineup(innings.battingTeam);
        const bowlingLineup = getLineup(innings.bowlingTeam);
        const bowlers = bowlingLineup.slice(-5);

        const strike = getStrikeState(matchId, innings, battingLineup);
        const striker = strike.striker;
        const nonStriker = strike.nonStriker;
        const currentOver = Math.floor(innings.legalBalls / 6) + 1;
        const bowler = bowlers[(currentOver - 1) % bowlers.length];

        const delivery = generateDelivery(rng, { striker, nonStriker });

        const txResult = await prisma.$transaction(async (tx) => {
          const updatedMatch = await tx.match.update({
            where: { id: matchId },
            data: { lastSeq: { increment: 1 } },
          });
          const seq = updatedMatch.lastSeq;

          const currentInnings = await tx.innings.findUnique({
            where: { id: innings.id },
          });

          const applied = applyDelivery(
            {
              runs: currentInnings.totalRuns,
              wickets: currentInnings.wickets,
              legalBalls: currentInnings.legalBalls,
            },
            delivery,
            { oversPerInnings: match.oversPerInnings }
          );

          const commentary = buildCommentary(
            delivery,
            striker,
            bowler,
            applied.ball
          );

          const createdBall = await tx.ball.create({
            data: {
              matchId,
              seq,
              inningsNumber: currentInnings.number,
              over: applied.ball.over,
              ballInOver: applied.ball.ballInOver,
              isLegal: applied.ball.isLegal,
              batter: striker,
              bowler,
              runsBatter: delivery.runsBatter,
              extraType: delivery.extraType,
              extraRuns: delivery.extraRuns,
              isWicket: delivery.isWicket,
              wicketType: delivery.wicketType ?? null,
              dismissedBatter: delivery.dismissedBatter ?? null,
              inningsRuns: applied.ball.inningsRuns,
              inningsWickets: applied.ball.inningsWickets,
              inningsLegalBalls: applied.ball.inningsLegalBalls,
              commentary,
            },
          });

          await tx.innings.update({
            where: { id: currentInnings.id },
            data: {
              totalRuns: applied.state.runs,
              wickets: applied.state.wickets,
              legalBalls: applied.state.legalBalls,
              status: applied.inningsComplete ? 'COMPLETED' : 'IN_PROGRESS',
            },
          });

          return { createdBall, applied, inningsNumber: currentInnings.number };
        });

        const { createdBall, applied, inningsNumber } = txResult;

        if (firstSeq === null) {
          firstSeq = createdBall.seq;
        }
        lastSeq = createdBall.seq;

        // Update strike rotation in memory after commit
        if (applied.inningsComplete) {
          strikeByMatch.delete(matchId);
        } else {
          if (delivery.isWicket) {
            const incomingBatter = battingLineup[applied.state.wickets + 1];
            if (delivery.dismissedBatter === strike.nonStriker) {
              strike.nonStriker = incomingBatter;
            } else {
              strike.striker = incomingBatter;
            }
          }

          if (runsCrossed(delivery) % 2 === 1) {
            const temp = strike.striker;
            strike.striker = strike.nonStriker;
            strike.nonStriker = temp;
          }

          if (applied.ball.isLegal && applied.ball.ballInOver === 6) {
            const temp = strike.striker;
            strike.striker = strike.nonStriker;
            strike.nonStriker = temp;
          }

          strike.wickets = applied.state.wickets;
          strike.legalBalls = applied.state.legalBalls;
        }

        // Emit events only AFTER the database transaction has committed
        ballBus.emit('ball', toPublicBall(createdBall));

        if (applied.ball.isLegal && applied.ball.ballInOver === 6) {
          console.log(
            `Match ${matchId}: Innings ${inningsNumber} over ${applied.ball.over} complete (${applied.state.runs}/${applied.state.wickets})`
          );
        }

        if (applied.inningsComplete) {
          console.log(
            `Match ${matchId}: Innings ${inningsNumber} complete (${applied.state.runs}/${applied.state.wickets} in ${formatOvers(applied.state.legalBalls)} overs)`
          );
          ballBus.emit('inningsComplete', { matchId, inningsNumber });
        }
      }

      return { generated: count, firstSeq, lastSeq };
    });
  }

  function start(matchId) {
    if (running) {
      return;
    }
    running = true;
    let targetTime = Date.now() + intervalMs;

    const tick = async () => {
      if (!running) {
        return;
      }

      try {
        await generateBalls(matchId, 1);
      } catch (err) {
        console.error('Simulator tick failed:', err);
      }

      if (!running) {
        return;
      }

      targetTime += intervalMs;
      const now = Date.now();
      let delay = targetTime - now;
      if (delay < 0) {
        // Avoid rapid catch-up bursts if a tick took longer than intervalMs
        targetTime = now + intervalMs;
        delay = intervalMs;
      }
      timer = setTimeout(tick, delay);
    };

    timer = setTimeout(tick, intervalMs);
  }

  function stop() {
    running = false;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  return { generateBalls, start, stop };
}
