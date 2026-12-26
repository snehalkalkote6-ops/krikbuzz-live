import http from 'node:http';
import { ai } from './ai/index.js';
import app from './app.js';
import { ensureAdminUser, ensureDemoMatch } from './bootstrap.js';
import { startCommentaryWorker } from './commentary/worker.js';
import { assertConfig } from './config.js';
import { prisma } from './db/prisma.js';
import { activity } from './realtime/activity.js';
import { ballBus } from './realtime/ballBus.js';
import { broadcaster } from './realtime/broadcaster.js';
import { attachHub } from './realtime/hub.js';
import { startPredictionScorer } from './realtime/predictionScorer.js';
import { simulator } from './simulator/index.js';

async function start() {
  assertConfig();

  if (!process.env.ADMIN_EMAIL?.trim() || !process.env.ADMIN_PASSWORD) {
    console.warn(
      'Warning: ADMIN_EMAIL or ADMIN_PASSWORD is not set; admin user bootstrap was skipped.'
    );
  }

  await ensureDemoMatch();
  await ensureAdminUser();

  const PORT = Number(process.env.PORT) || 4000;
  const nodeEnv = process.env.NODE_ENV || 'development';
  const server = http.createServer(app);
  const hub = attachHub(server, { prisma, ballBus });
  broadcaster.setHub(hub);
  const stopScorer = startPredictionScorer({ prisma, ballBus, hub });

  await new Promise((resolve) => {
    server.listen(PORT, '0.0.0.0', () => {
      console.log(
        `Krikbuzz Live server listening on http://0.0.0.0:${PORT} (NODE_ENV=${nodeEnv})`
      );
      resolve();
    });
  });

  const stopCommentary = startCommentaryWorker({
    prisma,
    ballBus,
    broadcaster,
    ai,
    activity,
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
    stopCommentary();
    stopScorer();
    await hub.close();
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
