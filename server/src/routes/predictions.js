import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { BUCKETS } from '../engine/predictions.js';
import { requireAuth } from '../middleware/auth.js';
import {
  createPrediction,
  getOpenState,
} from '../services/predictionService.js';

const router = Router({ mergeParams: true });

const createPredictionSchema = z.object({
  innings: z.coerce.number().int().min(1),
  over: z.coerce.number().int().min(1),
  bucket: z.enum(BUCKETS),
});

router.get('/window', async (req, res) => {
  const match = await prisma.match.findUnique({
    where: { id: req.params.id },
  });

  if (!match) {
    return res.status(404).json({ error: 'Match not found' });
  }

  const open = await getOpenState(prisma, match);
  return res.json({ open });
});

router.get('/me', requireAuth, async (req, res) => {
  const rows = await prisma.prediction.findMany({
    where: {
      userId: req.user.id,
      matchId: req.params.id,
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      inningsNumber: true,
      over: true,
      bucket: true,
      actualBucket: true,
      points: true,
      createdAt: true,
      scoredAt: true,
    },
  });

  const predictions = rows.map((row) => ({
    innings: row.inningsNumber,
    over: row.over,
    bucket: row.bucket,
    actualBucket: row.actualBucket,
    points: row.points,
    createdAt: row.createdAt,
    scoredAt: row.scoredAt,
  }));

  return res.json({ predictions });
});

router.post('/', requireAuth, async (req, res) => {
  const { innings, over, bucket } = createPredictionSchema.parse(
    req.body ?? {}
  );

  const prediction = await createPrediction(prisma, {
    userId: req.user.id,
    matchId: req.params.id,
    innings,
    over,
    bucket,
  });

  return res.status(201).json({
    prediction: {
      id: prediction.id,
      matchId: prediction.matchId,
      innings: prediction.inningsNumber,
      over: prediction.over,
      bucket: prediction.bucket,
      createdAt: prediction.createdAt,
    },
  });
});

export default router;
