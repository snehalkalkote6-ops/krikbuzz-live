import { ZodError } from 'zod';

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      })),
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON' });
  }

  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({ error: 'Request body too large' });
  }

  if (Number.isInteger(err?.status) && err.status >= 400 && err.status < 500) {
    const body = { error: err.message };
    if (err.open !== undefined) {
      body.open = err.open;
    }
    return res.status(err.status).json(body);
  }

  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
}
