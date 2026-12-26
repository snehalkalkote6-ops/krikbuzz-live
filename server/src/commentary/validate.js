export const FORBIDDEN_COMMENTARY_WORDS = [
  'cover',
  'midwicket',
  'mid-wicket',
  'square leg',
  'point',
  'slip',
  'gully',
  'long-on',
  'long-off',
  'fine leg',
  'third man',
  'yorker',
  'bouncer',
  'googly',
  'full toss',
  'free hit',
  'crowd',
  'pitch',
  'rain',
  'weather',
  'record',
  'century',
  'fifty',
  'hundred',
  'hat-trick',
  'career',
  'captain',
];

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const FORBIDDEN_PATTERNS = FORBIDDEN_COMMENTARY_WORDS.map(
  (word) => new RegExp(`\\b${escapeRegExp(word)}\\b`, 'i')
);

function buildAllowedDigitSet(ball) {
  const allowed = new Set();
  const runsBatter = ball.runsBatter ?? 0;
  const extraRuns = ball.extraRuns ?? 0;
  const totalRuns = ball.totalRuns ?? runsBatter + extraRuns;
  const scoreRuns = ball.score?.runs ?? ball.inningsRuns ?? 0;
  const scoreWickets = ball.score?.wickets ?? ball.inningsWickets ?? 0;

  allowed.add(String(runsBatter));
  allowed.add(String(extraRuns));
  allowed.add(String(totalRuns));
  allowed.add(String(scoreRuns));
  allowed.add(String(scoreWickets));

  if (ball.over !== undefined && ball.over !== null) {
    allowed.add(String(ball.over));
  }

  if (typeof ball.score?.overs === 'string') {
    for (const part of ball.score.overs.split('.')) {
      if (part) {
        allowed.add(part);
      }
    }
  }

  return allowed;
}

export function validateCommentaryLine(line, ball) {
  if (typeof line !== 'string') {
    return false;
  }

  const trimmed = line.trim();
  if (!trimmed || line.length > 140) {
    return false;
  }

  if (/[\r\n]/.test(line)) {
    return false;
  }

  const allowedDigits = buildAllowedDigitSet(ball);
  const digitMatches = line.match(/\d+/g) ?? [];
  for (const digits of digitMatches) {
    if (!allowedDigits.has(digits)) {
      return false;
    }
  }

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(line)) {
      return false;
    }
  }

  return true;
}
