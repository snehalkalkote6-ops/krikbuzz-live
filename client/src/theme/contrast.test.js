import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';

function parseBlockTokens(css, selectorPattern) {
  const match = css.match(selectorPattern);
  assert.ok(match, `Could not find CSS block matching ${selectorPattern}`);
  const block = match[1];
  const tokens = {};
  const tokenRegex = /--color-([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g;
  for (const entry of block.matchAll(tokenRegex)) {
    tokens[entry[1]] = entry[2];
  }
  return tokens;
}

function channelLuminance(byte) {
  const s = byte / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
}

function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

const REQUIRED_PAIRS = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'surface-2'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['primary', 'surface'],
  ['danger', 'surface'],
  ['on-primary', 'primary'],
  ['on-highlight', 'highlight'],
];

describe('theme contrast WCAG AA (>= 4.5)', () => {
  const cssUrl = new URL('../index.css', import.meta.url);
  const css = fs.readFileSync(cssUrl, 'utf8');
  const darkTokens = parseBlockTokens(css, /:root\s*\{([\s\S]*?)\n\}/);
  const lightTokens = parseBlockTokens(
    css,
    /\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/
  );

  for (const [themeName, tokens] of [
    ['dark', darkTokens],
    ['light', lightTokens],
  ]) {
    for (const [fg, bg] of REQUIRED_PAIRS) {
      test(`${themeName}: ${fg} (${tokens[fg]}) on ${bg} (${tokens[bg]}) >= 4.5`, () => {
        assert.ok(tokens[fg], `Missing --color-${fg} in ${themeName}`);
        assert.ok(tokens[bg], `Missing --color-${bg} in ${themeName}`);
        const ratio = contrastRatio(tokens[fg], tokens[bg]);
        assert.ok(
          ratio >= 4.5,
          `Contrast ${ratio.toFixed(2)} is below 4.5 for ${fg} on ${bg} in ${themeName}`
        );
      });
    }
  }
});
