import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildInviteLinks } from './invite.js';

describe('buildInviteLinks', () => {
  test('builds invite url and encoded WhatsApp, Telegram, and Email share links', () => {
    const links = buildInviteLinks({
      origin: 'https://krikbuzz.example/',
      matchId: 'demo',
      title: 'Midnight XI vs Teal Strikers',
    });

    assert.equal(links.url, 'https://krikbuzz.example/match/demo?invite=1');
    assert.ok(links.whatsapp.startsWith('https://wa.me/?text='));
    assert.ok(
      decodeURIComponent(links.whatsapp).includes(
        'https://krikbuzz.example/match/demo?invite=1'
      )
    );
    assert.ok(links.telegram.startsWith('https://t.me/share/url?url='));
    assert.ok(links.telegram.includes(encodeURIComponent(links.url)));
    assert.ok(links.email.startsWith('mailto:?subject='));
    assert.ok(decodeURIComponent(links.email).includes(links.url));
  });
});
