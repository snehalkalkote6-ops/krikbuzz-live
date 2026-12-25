import { randomUUID } from 'node:crypto';
import http from 'node:http';
import app from './app.js';
import { hashPassword } from './auth/passwords.js';
import { signToken } from './auth/tokens.js';
import { prisma } from './db/prisma.js';
import { ballBus } from './realtime/ballBus.js';
import { attachHub } from './realtime/hub.js';

export function createSeededRng(seed = 123456789) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function createTestMatch(overrides = {}) {
  const id = overrides.id ?? `test-${randomUUID()}`;
  return prisma.match.create({
    data: {
      id,
      title: overrides.title ?? 'Test Match',
      teamA: overrides.teamA ?? 'Test A',
      teamB: overrides.teamB ?? 'Test B',
      oversPerInnings: overrides.oversPerInnings ?? 20,
      status: overrides.status ?? 'LIVE',
      isSimulated: overrides.isSimulated ?? true,
    },
  });
}

export async function createTestUser({
  role = 'FAN',
  name = 'Test User',
} = {}) {
  const email = `test-${randomUUID()}@example.com`;
  const passwordHash = await hashPassword('test-password-123');
  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role,
    },
  });
  return { user, token: signToken(user.id) };
}

export async function startHttpHubServer() {
  const server = http.createServer(app);
  const hub = attachHub(server, { prisma, ballBus });

  await new Promise((resolve) => {
    server.listen(0, () => resolve());
  });

  const { port } = server.address();
  return {
    server,
    hub,
    port,
    httpBaseUrl: `http://127.0.0.1:${port}`,
    wsBaseUrl: `ws://127.0.0.1:${port}`,
  };
}

export async function closeHttpHubServer({ server, hub }) {
  if (hub) {
    await hub.close();
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
}

export async function cleanupTestData({ matchIds = [], userIds = [] }) {
  if (matchIds.length > 0) {
    await prisma.match.deleteMany({
      where: { id: { in: matchIds } },
    });
  }
  if (userIds.length > 0) {
    await prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });
  }
}
