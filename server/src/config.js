const MIN_JWT_SECRET_LENGTH = 32;

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be set and at least ${MIN_JWT_SECRET_LENGTH} characters long.`
    );
  }
  return secret;
}

export function getClientOrigins() {
  const raw = process.env.CLIENT_ORIGIN;
  if (!raw || !raw.trim()) {
    return ['http://localhost:5173'];
  }

  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.length > 0 ? origins : ['http://localhost:5173'];
}

// Fail fast at startup if required environment settings are missing or invalid
export function assertConfig() {
  getJwtSecret();
}
