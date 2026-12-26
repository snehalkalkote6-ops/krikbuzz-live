import { Router } from 'express';
import { z } from 'zod';
import { ai as defaultAi } from '../ai/index.js';
import { createAskService } from '../ask/service.js';
import { prisma as defaultPrisma } from '../db/prisma.js';
import { optionalAuth } from '../middleware/auth.js';
import { activity } from '../realtime/activity.js';
import { createSlidingWindowLimiter } from '../services/slidingWindowLimiter.js';

const askBodySchema = z.object({
  question: z
    .string()
    .transform((value) =>
      value.replace(/[\u0000-\u001F\u007F]/g, '').trim()
    )
    .refine(
      (value) => value.length >= 3,
      'Question must be at least 3 characters'
    )
    .refine(
      (value) => value.length <= 300,
      'Question must be at most 300 characters'
    ),
});

export function createAskRouter({ prisma, ai, limiters }) {
  const router = Router({ mergeParams: true });
  const askService = createAskService({ prisma, ai });

  router.post('/', optionalAuth, async (req, res) => {
    const { question } = askBodySchema.parse(req.body ?? {});

    const match = await prisma.match.findUnique({
      where: { id: req.params.id },
      select: { id: true },
    });

    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    activity.touch(match.id);

    const rate = req.user
      ? limiters.user.hit(req.user.id)
      : limiters.ip.hit(req.ip);

    if (!rate.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(rate.retryAfterMs / 1000)
      );
      res.set('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: 'Too many questions. Please slow down.',
        retryAfterSeconds,
      });
    }

    const result = await askService.answerQuestion({
      matchId: req.params.id,
      question,
    });

    return res.status(200).json(result);
  });

  return router;
}

const defaultRouter = createAskRouter({
  prisma: defaultPrisma,
  ai: defaultAi,
  limiters: {
    user: createSlidingWindowLimiter({ max: 10, windowMs: 60_000 }),
    ip: createSlidingWindowLimiter({ max: 5, windowMs: 60_000 }),
  },
});

export default defaultRouter;
