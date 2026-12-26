import { Router } from 'express';
import { z } from 'zod';
import { ai as defaultAi } from '../ai/index.js';
import { prisma as defaultPrisma } from '../db/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { moderateMessage } from '../moderation/index.js';
import { broadcaster as defaultBroadcaster } from '../realtime/broadcaster.js';
import { createSlidingWindowLimiter } from '../services/slidingWindowLimiter.js';

const chatBodySchema = z.object({
  text: z
    .string()
    .transform((value) =>
      value.replace(/[\u0000-\u001F\u007F]/g, '').trim()
    )
    .refine((value) => value.length >= 1, 'Message text is required')
    .refine(
      (value) => value.length <= 280,
      'Message text must be at most 280 characters'
    ),
});

const chatQuerySchema = z.object({
  limit: z
    .string()
    .regex(/^\d+$/, 'limit must be an integer from 1 to 100')
    .transform(Number)
    .refine(
      (n) => n >= 1 && n <= 100,
      'limit must be an integer from 1 to 100'
    )
    .optional()
    .default(50),
});

export function createChatRouter({ prisma, ai, limiter, broadcaster }) {
  const router = Router({ mergeParams: true });

  router.get('/', async (req, res) => {
    const { limit } = chatQuerySchema.parse(req.query);

    const match = await prisma.match.findUnique({
      where: { id: req.params.id },
      select: { id: true },
    });

    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const newestFirst = await prisma.chatMessage.findMany({
      where: { matchId: req.params.id },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        matchId: true,
        text: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return res.json({ messages: newestFirst.reverse() });
  });

  router.post('/', requireAuth, async (req, res) => {
    const { text } = chatBodySchema.parse(req.body ?? {});

    const match = await prisma.match.findUnique({
      where: { id: req.params.id },
      select: { id: true },
    });

    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const rate = limiter.hit(req.user.id);
    if (!rate.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(rate.retryAfterMs / 1000)
      );
      res.set('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: 'Too many messages. Please slow down.',
        retryAfterSeconds,
      });
    }

    const moderation = await moderateMessage({ text, ai });
    if (!moderation.allowed) {
      return res.status(422).json({
        error: 'Message blocked by moderation',
        reason: moderation.reason,
      });
    }

    const message = await prisma.chatMessage.create({
      data: {
        matchId: req.params.id,
        userId: req.user.id,
        text,
      },
      select: {
        id: true,
        matchId: true,
        text: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    broadcaster.broadcast(req.params.id, { type: 'chat', message });
    return res.status(201).json({ message });
  });

  return router;
}

const defaultRouter = createChatRouter({
  prisma: defaultPrisma,
  ai: defaultAi,
  limiter: createSlidingWindowLimiter({ max: 5, windowMs: 10_000 }),
  broadcaster: defaultBroadcaster,
});

export default defaultRouter;
