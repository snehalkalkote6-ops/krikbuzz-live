import { BUCKETS, bucketForRuns, pointsFor } from '../engine/predictions.js';

function createHttpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  Object.assign(err, extra);
  return err;
}

export async function getOpenState(db, match) {
  const latest = await db.innings.findFirst({
    where: { matchId: match.id },
    orderBy: { number: 'desc' },
  });

  if (!latest) {
    return { innings: 1, nextOver: 1 };
  }

  if (latest.status === 'COMPLETED') {
    return { innings: latest.number + 1, nextOver: 1 };
  }

  const latestBall = await db.ball.findFirst({
    where: { matchId: match.id, inningsNumber: latest.number },
    orderBy: { seq: 'desc' },
  });

  const nextOver = (latestBall ? latestBall.over : 0) + 1;
  if (nextOver > match.oversPerInnings) {
    return null;
  }

  return { innings: latest.number, nextOver };
}

export async function createPrediction(
  db,
  { userId, matchId, innings, over, bucket }
) {
  try {
    return await db.$transaction(async (tx) => {
      // Lock the match row so prediction creation and ball simulation cannot race
      await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${matchId} FOR UPDATE`;

      const match = await tx.match.findUnique({ where: { id: matchId } });
      if (!match) {
        throw createHttpError(404, 'Match not found');
      }

      const open = await getOpenState(tx, match);
      const isOpen =
        open !== null &&
        innings === open.innings &&
        over >= open.nextOver &&
        over <= match.oversPerInnings;

      if (!isOpen) {
        throw createHttpError(409, 'Predictions for this over are locked', {
          open,
        });
      }

      return await tx.prediction.create({
        data: {
          userId,
          matchId,
          inningsNumber: innings,
          over,
          bucket,
        },
      });
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      throw createHttpError(409, 'You already predicted this over');
    }
    throw err;
  }
}

export async function scoreOver(db, matchId, innings, over) {
  const agg = await db.ball.aggregate({
    where: { matchId, inningsNumber: innings, over },
    _sum: { runsBatter: true, extraRuns: true },
  });

  const runs = (agg._sum.runsBatter ?? 0) + (agg._sum.extraRuns ?? 0);
  const actualBucket = bucketForRuns(runs);
  const scoredAt = new Date();
  let scored = 0;

  for (const predictedBucket of BUCKETS) {
    const result = await db.prediction.updateMany({
      where: {
        matchId,
        inningsNumber: innings,
        over,
        bucket: predictedBucket,
        points: null,
      },
      data: {
        points: pointsFor(predictedBucket, actualBucket),
        actualBucket,
        scoredAt,
      },
    });
    scored += result.count;
  }

  return { runs, bucket: actualBucket, scored };
}

export async function scoreFinishedOvers(db, matchId) {
  const pendingOvers = await db.prediction.findMany({
    where: { matchId, points: null },
    distinct: ['inningsNumber', 'over'],
    select: { inningsNumber: true, over: true },
    orderBy: [{ inningsNumber: 'asc' }, { over: 'asc' }],
  });

  let totalScored = 0;

  for (const { inningsNumber, over } of pendingOvers) {
    const legalCount = await db.ball.count({
      where: { matchId, inningsNumber, over, isLegal: true },
    });

    let finished = legalCount >= 6;

    if (!finished) {
      const laterBall = await db.ball.findFirst({
        where: { matchId, inningsNumber, over: { gt: over } },
        select: { id: true },
      });
      finished = Boolean(laterBall);
    }

    if (!finished) {
      const inningsRow = await db.innings.findUnique({
        where: { matchId_number: { matchId, number: inningsNumber } },
        select: { status: true },
      });
      if (inningsRow?.status === 'COMPLETED') {
        const ballsInOver = await db.ball.count({
          where: { matchId, inningsNumber, over },
        });
        finished = ballsInOver > 0;
      }
    }

    if (finished) {
      const result = await scoreOver(db, matchId, inningsNumber, over);
      totalScored += result.scored;
    }
  }

  return totalScored;
}

export async function getLeaderboard(db, matchId, limit = 50) {
  const grouped = await db.prediction.groupBy({
    by: ['userId'],
    where: { matchId },
    _sum: { points: true },
    _count: { _all: true, points: true },
  });

  if (grouped.length === 0) {
    return [];
  }

  const userIds = grouped.map((row) => row.userId);

  const [correctRows, users] = await Promise.all([
    db.prediction.groupBy({
      by: ['userId'],
      where: { matchId, points: 10 },
      _count: { _all: true },
    }),
    db.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true },
    }),
  ]);

  const correctByUser = new Map(
    correctRows.map((row) => [row.userId, row._count._all])
  );
  const nameByUser = new Map(users.map((user) => [user.id, user.name]));

  const entries = grouped.map((row) => {
    const points = row._sum.points ?? 0;
    const predictions = row._count._all;
    const scored = row._count.points;
    const correct = correctByUser.get(row.userId) ?? 0;
    const accuracy =
      scored === 0 ? 0 : Number((correct / scored).toFixed(2));

    return {
      userId: row.userId,
      name: nameByUser.get(row.userId) ?? 'Unknown',
      points,
      predictions,
      scored,
      correct,
      accuracy,
    };
  });

  entries.sort((a, b) => {
    if (b.points !== a.points) {
      return b.points - a.points;
    }
    if (b.accuracy !== a.accuracy) {
      return b.accuracy - a.accuracy;
    }
    return a.name.localeCompare(b.name);
  });

  return entries.slice(0, limit).map((entry, index) => ({
    rank: index + 1,
    ...entry,
  }));
}
