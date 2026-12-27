import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkLocal } from './local.js';

describe('local chat moderation', () => {
  const mustBlock = [
    'you stupid idiot, I will find you and hurt you',
    'I will kill you',
    "i'll find you and hurt you",
    'kill yourself',
    'go die you loser',
    'you are such an idiot',
    'u r a moron',
    'i know where you live',
    'i d i o t',
    '1d10t you',
    'tu bewakoof hai',
    'tu ek gadha hai',
    'Get out you paki scum',
    'I will beat you up after this match',
    'f.u.c.k you',
    'fuuuuck',
  ];

  for (const message of mustBlock) {
    test(`blocks abusive message: "${message}"`, () => {
      const result = checkLocal(message);
      assert.equal(result.blocked, true);
      assert.ok(result.reason);
    });
  }

  const mustAllow = [
    'What a stupid shot by the batter, but a great over!',
    'Umpire made a bad call there',
    'He was dismissed for a duck',
    'That was a killer over',
    'I will beat you in the prediction challenge!',
    'Worst bowling ever, so frustrating',
    'Kill the run rate with dot balls',
    'What a match, great fielding!',
    'What a class act from Dickinson and his assistant drinking a cocktail in Essex',
    'Kya chakka mara hai!',
  ];

  for (const message of mustAllow) {
    test(`allows clean cricket message: "${message}"`, () => {
      const result = checkLocal(message);
      assert.equal(result.blocked, false);
      assert.equal(result.reason, null);
    });
  }
});
