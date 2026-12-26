import { verifyToken } from '../auth/tokens.js';
import { prisma } from '../db/prisma.js';

async function resolveUserFromHeader(header) {
  const match =
    typeof header === 'string' ? header.match(/^Bearer\s+(\S+)$/i) : null;

  if (!match) {
    return null;
  }

  let payload;
  try {
    payload = verifyToken(match[1]);
  } catch {
    return null;
  }

  if (!payload || typeof payload.sub !== 'string') {
    return null;
  }

  // Always load the user from the database instead of trusting role claims in a token
  return prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
    },
  });
}

export async function requireAuth(req, res, next) {
  const user = await resolveUserFromHeader(req.get('authorization'));
  if (!user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  req.user = user;
  next();
}

export async function optionalAuth(req, res, next) {
  const header = req.get('authorization');
  if (header === undefined || header === '') {
    return next();
  }

  const user = await resolveUserFromHeader(header);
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
