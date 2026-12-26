export class ApiError extends Error {
  constructor({ status, message, details = null, retryAfterSeconds = null }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

async function request(path, { method = 'GET', body, token, signal } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new ApiError({
      status: 0,
      message: 'Cannot reach the server',
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && token && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError({
      status: response.status,
      message: data?.error || `Request failed (${response.status})`,
      details: data?.details ?? null,
      retryAfterSeconds: data?.retryAfterSeconds ?? null,
    });
  }

  return data;
}

function buildQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

export function getMatches({ signal } = {}) {
  return request('/api/matches', { signal });
}

export function getMatch(matchId, { signal } = {}) {
  return request(`/api/matches/${encodeURIComponent(matchId)}`, { signal });
}

export function getMatchBalls(matchId, { since, limit, signal } = {}) {
  const qs = buildQuery({ since, limit });
  return request(`/api/matches/${encodeURIComponent(matchId)}/balls${qs}`, {
    signal,
  });
}

export function signup({ email, password, name }, { signal } = {}) {
  return request('/api/auth/signup', {
    method: 'POST',
    body: { email, password, name },
    signal,
  });
}

export function login({ email, password }, { signal } = {}) {
  return request('/api/auth/login', {
    method: 'POST',
    body: { email, password },
    signal,
  });
}

export function getMe({ token, signal } = {}) {
  return request('/api/auth/me', { token, signal });
}

export function getPredictionWindow(matchId, { signal } = {}) {
  return request(
    `/api/matches/${encodeURIComponent(matchId)}/predictions/window`,
    { signal }
  );
}

export function createPrediction(
  matchId,
  { innings, over, bucket },
  { token, signal } = {}
) {
  return request(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
    method: 'POST',
    body: { innings, over, bucket },
    token,
    signal,
  });
}

export function getMyPredictions(matchId, { token, signal } = {}) {
  return request(
    `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
    { token, signal }
  );
}

export function getLeaderboard(matchId, { limit, signal } = {}) {
  const qs = buildQuery({ limit });
  return request(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard${qs}`,
    { signal }
  );
}

export function getChatMessages(matchId, { limit, signal } = {}) {
  const qs = buildQuery({ limit });
  return request(`/api/matches/${encodeURIComponent(matchId)}/chat${qs}`, {
    signal,
  });
}

export function postChatMessage(matchId, { text }, { token, signal } = {}) {
  return request(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
    method: 'POST',
    body: { text },
    token,
    signal,
  });
}

export function askMatch(matchId, { question }, { token, signal } = {}) {
  return request(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
    method: 'POST',
    body: { question },
    token,
    signal,
  });
}

export function simulateBalls(matchId, { balls }, { token, signal } = {}) {
  return request(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
    method: 'POST',
    body: { balls },
    token,
    signal,
  });
}
