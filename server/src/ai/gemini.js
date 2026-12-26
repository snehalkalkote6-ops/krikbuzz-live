import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const CIRCUIT_PAUSE_MS = 60_000;
const LOG_THROTTLE_MS = 60_000;

export class AiUnavailableError extends Error {
  constructor(reason, message = `AI unavailable: ${reason}`) {
    super(message);
    this.name = 'AiUnavailableError';
    this.reason = reason;
  }
}

function parseJsonResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Empty JSON response');
  }
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(stripped);
}

function shouldTripCircuitBreaker(err) {
  const status = err?.status ?? err?.statusCode;
  if (status === 429 || (Number.isInteger(status) && status >= 500)) {
    return true;
  }
  const message = String(err?.message ?? '');
  return /429|RESOURCE_EXHAUSTED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|fetch failed|network/i.test(
    message
  );
}

export function createAiClient({
  apiKey,
  model = 'gemini-3.1-flash-lite',
  budget,
  timeoutMs = 8000,
  logger = console,
}) {
  const configured = typeof apiKey === 'string' && apiKey.trim().length > 0;
  let sdkClient = null;
  let pausedUntil = 0;
  let lastErrorLogAt = 0;

  function logShortWarning(message) {
    const now = Date.now();
    if (now - lastErrorLogAt >= LOG_THROTTLE_MS) {
      lastErrorLogAt = now;
      logger.warn(message);
    }
  }

  function isConfigured() {
    return configured;
  }

  function getClient() {
    if (!sdkClient) {
      sdkClient = new GoogleGenAI({ apiKey });
    }
    return sdkClient;
  }

  async function generateJson({
    kind,
    system,
    prompt,
    schema,
    maxOutputTokens = 400,
    timeoutMs: callTimeoutMs,
  }) {
    if (!configured) {
      throw new AiUnavailableError('not_configured');
    }

    if (Date.now() < pausedUntil) {
      throw new AiUnavailableError('paused');
    }

    if (budget && !budget.tryAcquire(kind)) {
      throw new AiUnavailableError('budget');
    }

    const effectiveTimeout = callTimeoutMs ?? timeoutMs;
    const config = {
      systemInstruction: system,
      temperature: 0.3,
      maxOutputTokens,
      responseMimeType: 'application/json',
      responseJsonSchema: schema,
    };

    if (typeof model === 'string' && model.includes('gemini-3')) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
    }

    let timeoutId;
    const timeoutSymbol = Symbol('ai-timeout');

    const timeoutPromise = new Promise((resolve) => {
      timeoutId = setTimeout(() => resolve(timeoutSymbol), effectiveTimeout);
    });

    let response;
    try {
      const requestPromise = getClient().models.generateContent({
        model,
        contents: prompt,
        config,
      });

      const outcome = await Promise.race([requestPromise, timeoutPromise]);
      if (outcome === timeoutSymbol) {
        logShortWarning(`Gemini AI timeout (${kind}) after ${effectiveTimeout}ms`);
        throw new AiUnavailableError('timeout');
      }
      response = outcome;
    } catch (err) {
      if (err instanceof AiUnavailableError) {
        throw err;
      }

      if (shouldTripCircuitBreaker(err)) {
        pausedUntil = Date.now() + CIRCUIT_PAUSE_MS;
      }

      const code = err?.status ?? err?.code ?? 'error';
      logShortWarning(`Gemini AI request failed (${kind}, ${code})`);
      throw new AiUnavailableError('error');
    } finally {
      clearTimeout(timeoutId);
    }

    try {
      return parseJsonResponse(response?.text);
    } catch {
      logShortWarning(`Gemini AI returned invalid JSON (${kind})`);
      throw new AiUnavailableError('bad_json');
    }
  }

  return { isConfigured, generateJson };
}
