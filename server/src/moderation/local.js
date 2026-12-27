import {
  BLOCKED_WORDS,
  HATE_SLURS,
  INSULT_WORDS,
  SECOND_PERSON_WORDS,
  THREAT_PHRASES,
  THREAT_TARGETS,
  VIOLENT_VERBS,
} from './blocklist.js';

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function alternation(words) {
  return words.map(escapeRegExp).join('|');
}

const SLUR_SET = new Set(HATE_SLURS);
const INSULT_SET = new Set(INSULT_WORDS);
const OBFUSCATION_WORDS = new Set([
  ...BLOCKED_WORDS,
  ...INSULT_WORDS,
  'kys',
]);

const WORD_PATTERNS = BLOCKED_WORDS.map((word) => ({
  word,
  pattern: new RegExp(`\\b${escapeRegExp(word)}\\b`),
}));

const THREAT_PHRASE_PATTERNS = THREAT_PHRASES.map(
  (phrase) => new RegExp(`\\b${escapeRegExp(phrase)}\\b`)
);

const INTENT_ALT = alternation([
  'i will',
  'i am going to',
  'im going to',
  'im gonna',
  'i gonna',
  'i want to',
  'i wanna',
  'i plan to',
  'ill',
]);
const VERB_ALT = alternation(VIOLENT_VERBS);
const TARGET_ALT = alternation(THREAT_TARGETS);
const PERSON_ALT = alternation(SECOND_PERSON_WORDS);
const INSULT_ALT = alternation(INSULT_WORDS);

// First-person intent + violent verb (or "beat up", never plain "beat") + person target
const INTENT_THREAT_PATTERN = new RegExp(
  `\\b(?:${INTENT_ALT})\\b(?:\\W+\\w+){0,4}\\W+(?:\\b(?:${VERB_ALT})\\b(?:\\W+\\w+){0,3}\\W+\\b(?:${TARGET_ALT})|\\bbeat\\W+up\\b(?:\\W+\\w+){0,2}\\W+\\b(?:${TARGET_ALT})|\\bbeat\\W+(?:${TARGET_ALT})\\W+up)\\b`
);

// "find you" followed by a violent verb or "beat up" within 6 words
const FIND_YOU_THREAT_PATTERN = new RegExp(
  `\\bfind\\W+(?:you|u)\\b(?:\\W+\\w+){0,6}\\W+(?:\\b(?:${VERB_ALT})\\b|\\bbeat\\W+up\\b|\\bbeat\\W+(?:you|u)\\W+up\\b)`
);

// Second-person word within 0-3 words before an insult, or an insult directly followed by you/u
const PERSON_INSULT_PATTERN = new RegExp(
  `(?:\\b(?:${PERSON_ALT})\\b(?:\\W+\\w+){0,3}\\W+\\b(?:${INSULT_ALT})\\b|\\b(?:${INSULT_ALT})\\W+(?:you|u)\\b)`
);

function normaliseWithMeta(text) {
  if (typeof text !== 'string') {
    return { normalised: '', hasSpacedInsult: false };
  }

  let normalised = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bi['’]ll\b/g, 'i will')
    .replace(/\bi['’]m\b/g, 'i am')
    .replace(/\byou['’]re\b/g, 'youre')
    .replace(/\bi['’]ve\b/g, 'i have')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');

  // Collapse letters repeated 3+ times (e.g. "fuuuuck" -> "fuck")
  normalised = normalised.replace(/([a-z])\1{2,}/g, '$1');

  // Only collapse separated single letters when the squashed form is an abusive/insult word,
  // so legitimate short words like "u r a moron" keep their boundaries intact.
  let hasSpacedInsult = false;
  normalised = normalised.replace(
    /(?<![a-z0-9])([a-z](?:[\s._\-*]+[a-z]){2,})(?![a-z0-9])/g,
    (match) => {
      const squashed = match.replace(/[\s._\-*]+/g, '');
      if (!OBFUSCATION_WORDS.has(squashed)) {
        return match;
      }
      if (INSULT_SET.has(squashed)) {
        hasSpacedInsult = true;
      }
      return squashed;
    }
  );

  return { normalised, hasSpacedInsult };
}

export function normaliseText(text) {
  return normaliseWithMeta(text).normalised;
}

export function checkLocal(text) {
  const { normalised, hasSpacedInsult } = normaliseWithMeta(text);

  for (const pattern of THREAT_PHRASE_PATTERNS) {
    if (pattern.test(normalised)) {
      return { blocked: true, reason: 'threat' };
    }
  }

  if (
    INTENT_THREAT_PATTERN.test(normalised) ||
    FIND_YOU_THREAT_PATTERN.test(normalised)
  ) {
    return { blocked: true, reason: 'threat' };
  }

  for (const { word, pattern } of WORD_PATTERNS) {
    if (pattern.test(normalised)) {
      return {
        blocked: true,
        reason: SLUR_SET.has(word) ? 'hate' : 'profanity',
      };
    }
  }

  if (hasSpacedInsult || PERSON_INSULT_PATTERN.test(normalised)) {
    return { blocked: true, reason: 'harassment' };
  }

  return { blocked: false, reason: null };
}
