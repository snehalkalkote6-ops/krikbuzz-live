import {
  getLeaderboard,
  scoreFinishedOvers,
  scoreOver,
} from '../services/predictionService.js';

export function startPredictionScorer({ prisma, ballBus, hub }) {
  async function scoreAndBroadcast(matchId, innings, over) {
    const result = await scoreOver(prisma, matchId, innings, over);
    if (result.scored > 0) {
      hub.broadcast(matchId, {
        type: 'over_scored',
        matchId,
        innings,
        over,
        runs: result.runs,
        bucket: result.bucket,
      });
      const leaderboard = await getLeaderboard(prisma, matchId, 10);
      hub.broadcast(matchId, {
        type: 'leaderboard',
        matchId,
        leaderboard,
      });
    }
  }

  async function onBall(ball) {
    try {
      if (ball.isLegal && ball.ballInOver === 6) {
        await scoreAndBroadcast(ball.matchId, ball.innings, ball.over);
      }
    } catch (err) {
      console.error('Prediction scorer error on ball:', err);
    }
  }

  async function onInningsComplete({ matchId, inningsNumber }) {
    try {
      const highestBall = await prisma.ball.findFirst({
        where: { matchId, inningsNumber },
        orderBy: { over: 'desc' },
        select: { over: true },
      });
      if (highestBall) {
        await scoreAndBroadcast(matchId, inningsNumber, highestBall.over);
      }
    } catch (err) {
      console.error('Prediction scorer error on inningsComplete:', err);
    }
  }

  ballBus.on('ball', onBall);
  ballBus.on('inningsComplete', onInningsComplete);

  // Catch up on any finished overs that were not yet scored before startup
  (async () => {
    try {
      const matches = await prisma.match.findMany({ select: { id: true } });
      for (const match of matches) {
        await scoreFinishedOvers(prisma, match.id);
      }
    } catch (err) {
      console.error('Prediction scorer startup catch-up failed:', err);
    }
  })();

  return function stop() {
    ballBus.off('ball', onBall);
    ballBus.off('inningsComplete', onInningsComplete);
  };
}
