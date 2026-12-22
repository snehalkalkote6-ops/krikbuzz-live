import express from 'express';
import healthRouter from './routes/health.js';

const app = express();

// Hide the X-Powered-By header so we do not advertise the framework
app.disable('x-powered-by');

app.use('/api/health', healthRouter);

// Catch-all handler for any route that did not match above
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

export default app;
