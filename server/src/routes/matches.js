import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { buildScore } from '../engine/scoring.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { activity } from '../realtime/activity.js';
import { toPublicBall } from '../serializers/ball.js';
import { simulator } from '../simulator/index.js';

const router = Router();

const ballsQuerySchema = z.object({
  since: z
    .string()
    .regex(/^\d+$/, 'since must be an integer >= 0')
    .transform(Number)
    .optional()
    .default(0),
  limit: z
    .string()
    .regex(/^\d+$/, 'limit must be an integer from 1 to 5000')
    .transform(Number)
    .refine(
      (n) => n >= 1 && n <= 5000,
      'limit must be an integer from 1 to 5000'
    )
    .optional(),
});

const simulateBodySchema = z.object({
  balls: z
    .number()
    .int('balls must be an integer')
    .min(1, 'balls must be at least 1')
    .max(120, 'balls must be at most 120')
    .optional()
    .default(1),
});

function formatMatch(match) {
  const latestInnings = match.innings[0] ?? null;

  return {
    id: match.id,
    title: match.title,
    teamA: match.teamA,
    teamB: match.teamB,
    status: match.status,
    isSimulated: match.isSimulated,
    oversPerInnings: match.oversPerInnings,
    lastSeq: match.lastSeq,
    innings: latestInnings
      ? {
          number: latestInnings.number,
          battingTeam: latestInnings.battingTeam,
          bowlingTeam: latestInnings.bowlingTeam,
          status: latestInnings.status,
        }
      : null,
    score: latestInnings
      ? buildScore({
          runs: latestInnings.totalRuns,
          wickets: latestInnings.wickets,
          legalBalls: latestInnings.legalBalls,
        })
      : null,
  };
}

router.get('/', async (req, res) => {
  const matches = await prisma.match.findMany({
    orderBy: { createdAt: 'asc' },
    include: {
      innings: {
        orderBy: { number: 'desc' },
        take: 1,
      },
    },
  });

  for (const match of matches) {
    activity.touch(match.id);
  }

  res.json({ matches: matches.map(formatMatch) });
});

router.get('/:id', async (req, res) => {
  const match = await prisma.match.findUnique({
    where: { id: req.params.id },
    include: {
      innings: {
        orderBy: { number: 'desc' },
        take: 1,
      },
    },
  });

  if (!match) {
    return res.status(404).json({ error: 'Match not found' });
  }

  activity.touch(match.id);
  return res.json({ match: formatMatch(match) });
});

router.get('/:id/balls', async (req, res) => {
  const { since, limit } = ballsQuerySchema.parse(req.query);

  const match = await prisma.match.findUnique({
    where: { id: req.params.id },
    select: { id: true },
  });

  if (!match) {
    return res.status(404).json({ error: 'Match not found' });
  }

  activity.touch(match.id);
  const balls = await prisma.ball.findMany({
    where: {
      matchId: req.params.id,
      seq: { gt: since },
    },
    orderBy: { seq: 'asc' },
    ...(limit !== undefined ? { take: limit } : {}),
  });

  return res.json({ balls: balls.map(toPublicBall) });
});

router.post(
  '/:id/simulate',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res) => {
    const { balls } = simulateBodySchema.parse(req.body ?? {});
    const result = await simulator.generateBalls(req.params.id, balls);
    return res.status(200).json(result);
  }
);

export default router;
