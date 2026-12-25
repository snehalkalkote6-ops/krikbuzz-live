import app from './app.js';
import { ensureAdminUser, ensureDemoMatch } from './bootstrap.js';
import { assertConfig } from './config.js';
import { prisma } from './db/prisma.js';
import { simulator } from './simulator/index.js';

async function start() {
  assertConfig();
  await ensureDemoMatch();
  await ensureAdminUser();

  const PORT = Number(process.env.PORT) || 4000;
  const server = app.listen(PORT, () => {
    console.log(`Krikbuzz Live server listening on http://localhost:${PORT}`);
  });

  if (process.env.SIMULATOR_ENABLED !== 'false') {
    simulator.start('demo');
  }

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down...`);
    simulator.stop();
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
    process.exit(0);
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch(async (err) => {
  console.error('Failed to start server:', err);
  await prisma.$disconnect();
  process.exit(1);
});
