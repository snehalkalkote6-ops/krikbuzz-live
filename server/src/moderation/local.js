import { BLOCKED_WORDS, THREAT_PHRASES } from './blocklist.js';

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const WORD_PATTERNS = BLOCKED_WORDS.map(
  (word) => new RegExp(`\\b${escapeRegExp(word)}\\b`)
);

const THREAT_PATTERNS = THREAT_PHRASES.map(
  (phrase) => new RegExp(`\\b${escapeRegExp(phrase)}\\b`)
);

export function normaliseText(text) {
  if (typeof text !== 'string') {
    return '';
  }

  let normalised = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');

  // Collapse letters repeated 3+ times (e.g. "fuuuuck" -> "fuck")
  normalised = normalised.replace(/([a-z])\1{2,}/g, '$1');

  // Collapse separated single letters (e.g. "f.u.c.k" or "f u c k" -> "fuck")
  normalised = normalised.replace(
    /(?<![a-z0-9])([a-z](?:[\s._\-*]+[a-z]){2,})(?![a-z0-9])/g,
    (match) => match.replace(/[\s._\-*]+/g, '')
  );

  return normalised;
}

export function checkLocal(text) {
  const normalised = normaliseText(text);

  for (const pattern of THREAT_PATTERNS) {
    if (pattern.test(normalised)) {
      return { blocked: true, reason: 'threat' };
    }
  }

  for (const pattern of WORD_PATTERNS) {
    if (pattern.test(normalised)) {
      return { blocked: true, reason: 'profanity' };
    }
  }

  return { blocked: false, reason: null };
}
