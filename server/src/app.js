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

const app = express();

// Trust one proxy hop so req.ip reflects the real client IP in production
app.set('trust proxy', 1);

// Hide the X-Powered-By header so we do not advertise the framework
app.disable('x-powered-by');

app.use(cors({ origin: getClientOrigins() }));
app.use(express.json({ limit: '10kb' }));

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/matches/:id/ask', askRouter);
app.use('/api/matches/:id/chat', chatRouter);
app.use('/api/matches/:id/predictions', predictionsRouter);
app.use('/api/matches/:id/leaderboard', leaderboardRouter);
app.use('/api/matches', matchesRouter);

// Catch-all handler for any route that did not match above
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Final error handler must be registered last
app.use(errorHandler);

export default app;
