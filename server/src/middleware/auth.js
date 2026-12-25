import { verifyToken } from '../auth/tokens.js';
import { prisma } from '../db/prisma.js';

export async function requireAuth(req, res, next) {
  const header = req.get('authorization');
  const match = typeof header === 'string' ? header.match(/^Bearer\s+(\S+)$/i) : null;

  if (!match) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  let payload;
  try {
    payload = verifyToken(match[1]);
  } catch {
    return res.status(401).json({ error: 'Authentication required' });
  }

  if (!payload || typeof payload.sub !== 'string') {
    return res.status(401).json({ error: 'Authentication required' });
  }

  // Always load the user from the database instead of trusting role claims in a token
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
    },
  });

  if (!user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
}
