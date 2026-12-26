import { buildScore } from '../engine/scoring.js';

export function toPublicBall(dbBall) {
  return {
    type: 'ball',
    matchId: dbBall.matchId,
    seq: dbBall.seq,
    innings: dbBall.inningsNumber,
    over: dbBall.over,
    ballInOver: dbBall.ballInOver,
    isLegal: dbBall.isLegal,
    batter: dbBall.batter,
    bowler: dbBall.bowler,
    runsBatter: dbBall.runsBatter,
    extraType: dbBall.extraType,
    extraRuns: dbBall.extraRuns,
    totalRuns: dbBall.runsBatter + dbBall.extraRuns,
    isWicket: dbBall.isWicket,
    wicketType: dbBall.wicketType,
    dismissedBatter: dbBall.dismissedBatter,
    score: buildScore({
      runs: dbBall.inningsRuns,
      wickets: dbBall.inningsWickets,
      legalBalls: dbBall.inningsLegalBalls,
    }),
    commentary: dbBall.commentary,
    commentarySource: dbBall.commentarySource ?? null,
    createdAt:
      dbBall.createdAt instanceof Date
        ? dbBall.createdAt.toISOString()
        : new Date(dbBall.createdAt).toISOString(),
  };
}
