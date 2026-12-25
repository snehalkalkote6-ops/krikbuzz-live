import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { getLeaderboard } from '../services/predictionService.js';

const router = Router({ mergeParams: true });

const limitQuerySchema = z.object({
  limit: z
    .string()
    .regex(/^\d+$/, 'limit must be an integer from 1 to 200')
    .transform(Number)
    .refine(
      (n) => n >= 1 && n <= 200,
      'limit must be an integer from 1 to 200'
    )
    .optional()
    .default(50),
});

router.get('/', async (req, res) => {
  const { limit } = limitQuerySchema.parse(req.query);

  const match = await prisma.match.findUnique({
    where: { id: req.params.id },
    select: { id: true },
  });

  if (!match) {
    return res.status(404).json({ error: 'Match not found' });
  }

  const leaderboard = await getLeaderboard(prisma, req.params.id, limit);
  return res.json({ leaderboard });
});

export default router;
