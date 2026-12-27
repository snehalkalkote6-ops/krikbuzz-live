import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  filterMatches,
  getInitials,
  getTeamTone,
  parseDesktopSectionParam,
  parseTabParam,
} from './uiHelpers.js';

describe('UI pure helpers', () => {
  test('getInitials extracts 1-2 uppercase initials cleanly', () => {
    assert.equal(getInitials('Midnight XI'), 'MX');
    assert.equal(getInitials('Teal Strikers'), 'TS');
    assert.equal(getInitials('Demo'), 'DE');
    assert.equal(getInitials(''), '?');
  });

  test('getTeamTone returns a deterministic token tone name', () => {
    const a1 = getTeamTone('Midnight XI');
    const a2 = getTeamTone('Midnight XI');
    assert.equal(a1, a2);
    assert.ok(['teal', 'lime', 'sky', 'amber'].includes(a1));
  });

  test('filterMatches filters by status and case-insensitive search query', () => {
    const matches = [
      {
        id: 'demo',
        title: 'Demo Match (Simulated)',
        teamA: 'Midnight XI',
        teamB: 'Teal Strikers',
        status: 'LIVE',
      },
      {
        id: 'm2',
        title: 'Evening Fixture',
        teamA: 'Blue Hawks',
        teamB: 'Red Royals',
        status: 'SCHEDULED',
      },
    ];

    assert.equal(filterMatches(matches, { status: 'LIVE' }).length, 1);
    assert.equal(filterMatches(matches, { status: 'COMPLETED' }).length, 0);
    assert.equal(
      filterMatches(matches, { status: 'LIVE', query: 'teal' }).length,
      1
    );
    assert.equal(
      filterMatches(matches, { status: 'LIVE', query: 'hawks' }).length,
      0
    );
  });

  test('parseTabParam and parseDesktopSectionParam map ?tab query values', () => {
    assert.equal(parseTabParam('overview'), 'overview');
    assert.equal(parseTabParam('pulse'), 'overview');
    assert.equal(parseTabParam('scorecard'), 'scorecard');
    assert.equal(parseTabParam('feed'), 'feed');
    assert.equal(parseTabParam('predict'), 'predict');
    assert.equal(parseTabParam('board'), 'predict');
    assert.equal(parseTabParam('chat'), 'chat');
    assert.equal(parseTabParam('ask'), 'ask');
    assert.equal(parseTabParam('unknown'), null);
    assert.equal(parseTabParam(null), null);

    assert.equal(parseDesktopSectionParam('overs'), 'overs');
    assert.equal(parseDesktopSectionParam('board'), 'board');
    assert.equal(parseDesktopSectionParam('predict'), 'predict');
  });
});
