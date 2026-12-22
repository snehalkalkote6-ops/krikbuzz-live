import { Router } from 'express';

const router = Router();

// Simple health check endpoint to confirm the server is responding
router.get('/', (req, res) => {
  res.json({ status: 'ok' });
});

export default router;
