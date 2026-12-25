import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import { signToken } from '../auth/tokens.js';
import { prisma } from '../db/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { loginSchema, signupSchema } from '../validation/authSchemas.js';

const router = Router();

// Pre-computed dummy hash so failed logins for unknown emails still run bcrypt
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('krikbuzz-dummy-password', 10);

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
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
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

export default router;
