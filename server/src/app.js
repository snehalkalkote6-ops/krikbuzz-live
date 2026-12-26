import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { getClientOrigins } from './config.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRouter from './routes/auth.js';
import askRouter from './routes/ask.js';
import chatRouter from './routes/chat.js';
import healthRouter from './routes/health.js';
import leaderboardRouter from './routes/leaderboard.js';
import matchesRouter from './routes/matches.js';
import predictionsRouter from './routes/predictions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '..');

export function createApp() {
  const app = express();

  // Trust one proxy hop so req.ip reflects the real client IP in production
  app.set('trust proxy', 1);

  // Hide the X-Powered-By header so we do not advertise the framework
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), geolocation=(), microphone=(self)'
    );
    next();
  });

  const corsMiddleware =
    process.env.NODE_ENV === 'production'
      ? cors()
      : cors({ origin: getClientOrigins() });

  app.use(corsMiddleware);
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/matches/:id/ask', askRouter);
  app.use('/api/matches/:id/chat', chatRouter);
  app.use('/api/matches/:id/predictions', predictionsRouter);
  app.use('/api/matches/:id/leaderboard', leaderboardRouter);
  app.use('/api/matches', matchesRouter);

  const clientDist =
    process.env.CLIENT_DIST_DIR || path.resolve(serverDir, '../client/dist');
  const indexHtmlPath = path.join(clientDist, 'index.html');

  if (fs.existsSync(indexHtmlPath)) {
    app.use(
      express.static(clientDist, {
        index: false,
        setHeaders(res, filePath) {
          const relative = path.relative(clientDist, filePath);
          const isAsset =
            relative.startsWith(`assets${path.sep}`) ||
            relative.startsWith('assets/');

          if (isAsset) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=31536000, immutable'
            );
          } else {
            res.setHeader('Cache-Control', 'public, max-age=300');
          }
        },
      })
    );

    // Plain middleware for SPA HTML fallback (avoids Express 5 wildcard syntax)
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      if (
        req.path === '/api' ||
        req.path.startsWith('/api/') ||
        req.path === '/ws' ||
        req.path.startsWith('/ws/')
      ) {
        return next();
      }
      if (!req.accepts('html')) {
        return next();
      }
      return res.sendFile(indexHtmlPath);
    });
  }

  // Catch-all handler for any route that did not match above
  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Final error handler must be registered last
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
