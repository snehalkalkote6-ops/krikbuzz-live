import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import { signToken } from '../auth/tokens.js';
import { prisma as defaultPrisma } from '../db/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { createSlidingWindowLimiter } from '../services/slidingWindowLimiter.js';
import { loginSchema, signupSchema } from '../validation/authSchemas.js';

// Pre-computed dummy hash so failed logins for unknown emails still run bcrypt
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('krikbuzz-dummy-password', 10);

export function createAuthRouter({ prisma, loginLimiter }) {
  const router = Router();

  router.post('/signup', async (req, res) => {
    const { email, password, name } = signupSchema.parse(req.body ?? {});
    const passwordHash = await hashPassword(password);

    let user;
    try {
      user = await prisma.user.create({
        data: {
          email,
          name,
          passwordHash,
          role: 'FAN', // Always force FAN on public signup
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      });
    } catch (err) {
      if (err?.code === 'P2002') {
        return res.status(409).json({ error: 'Email already registered' });
      }
      throw err;
    }

    const token = signToken(user.id);
    return res.status(201).json({ token, user });
  });

  router.post('/login', async (req, res) => {
    const { email, password } = loginSchema.parse(req.body ?? {});
    const normalizedEmail = email.toLowerCase();
    const limitKey = `${normalizedEmail}|${req.ip}`;

    const limitStatus = loginLimiter.check(limitKey);
    if (!limitStatus.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(limitStatus.retryAfterMs / 1000)
      );
      res.set('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: 'Too many failed attempts. Try again later.',
        retryAfterSeconds,
      });
    }

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        passwordHash: true,
      },
    });

    if (!user) {
      await verifyPassword(password, DUMMY_PASSWORD_HASH);
      loginLimiter.hit(limitKey);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      loginLimiter.hit(limitKey);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signToken(user.id);
    return res.status(200).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}

const defaultRouter = createAuthRouter({
  prisma: defaultPrisma,
  loginLimiter: createSlidingWindowLimiter({
    max: 8,
    windowMs: 15 * 60_000,
  }),
});

export default defaultRouter;
