const TEAM_TONES = ['teal', 'lime', 'sky', 'amber'];

const MOBILE_TAB_ALIASES = new Map([
  ['overview', 'overview'],
  ['pulse', 'overview'],
  ['matchpulse', 'overview'],
  ['overs', 'overview'],
  ['scorecard', 'scorecard'],
  ['feed', 'feed'],
  ['ball-by-ball', 'feed'],
  ['predict', 'predict'],
  ['predictions', 'predict'],
  ['board', 'predict'],
  ['leaderboard', 'predict'],
  ['rewards', 'rewards'],
  ['chat', 'chat'],
  ['ask', 'ask'],
]);

const DESKTOP_SECTION_ALIASES = new Map([
  ['overview', 'matchpulse'],
  ['pulse', 'matchpulse'],
  ['matchpulse', 'matchpulse'],
  ['overs', 'overs'],
  ['scorecard', 'scorecard'],
  ['feed', 'feed'],
  ['ball-by-ball', 'feed'],
  ['predict', 'predict'],
  ['predictions', 'predict'],
  ['board', 'board'],
  ['leaderboard', 'board'],
  ['rewards', 'rewards'],
  ['chat', 'chat'],
  ['ask', 'ask'],
]);

export function getInitials(name) {
  const cleaned = String(name || '')
    .trim()
    .replace(/[^a-zA-Z0-9\s]/g, ' ');
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function getTeamTone(name) {
  const str = String(name || '').trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return TEAM_TONES[(hash >>> 0) % TEAM_TONES.length];
}

export function filterMatches(matches, { status, query = '' } = {}) {
  if (!Array.isArray(matches)) {
    return [];
  }
  const normalizedStatus = status ? String(status).toUpperCase() : null;
  const q = String(query || '').trim().toLowerCase();

  return matches.filter((match) => {
    if (!match) {
      return false;
    }
    if (normalizedStatus && match.status !== normalizedStatus) {
      return false;
    }
    if (!q) {
      return true;
    }
    const haystack = [match.teamA, match.teamB, match.title]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function parseTabParam(rawTab) {
  if (typeof rawTab !== 'string') {
    return null;
  }
  const key = rawTab.trim().toLowerCase();
  return MOBILE_TAB_ALIASES.get(key) ?? null;
}

export function parseDesktopSectionParam(rawTab) {
  if (typeof rawTab !== 'string') {
    return null;
  }
  const key = rawTab.trim().toLowerCase();
  return DESKTOP_SECTION_ALIASES.get(key) ?? null;
}
