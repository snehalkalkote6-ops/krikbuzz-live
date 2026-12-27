import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  THEME_STORAGE_KEY,
  applyTheme,
  getInitialTheme,
  getStoredTheme,
  saveTheme,
} from './theme.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
  };
}

describe('theme helpers', () => {
  test('getInitialTheme prefers stored krikbuzz.theme over system preference', () => {
    const storage = createMemoryStorage({ [THEME_STORAGE_KEY]: 'light' });
    const matchMedia = () => ({ matches: false });
    assert.equal(getInitialTheme({ storage, matchMedia }), 'light');
  });

  test('getInitialTheme falls back to system preference when storage is empty or throws', () => {
    const empty = createMemoryStorage();
    assert.equal(
      getInitialTheme({ storage: empty, matchMedia: () => ({ matches: true }) }),
      'light'
    );
    assert.equal(
      getInitialTheme({ storage: empty, matchMedia: () => ({ matches: false }) }),
      'dark'
    );

    const brokenStorage = {
      getItem() {
        throw new Error('Storage disabled');
      },
    };
    assert.equal(
      getInitialTheme({
        storage: brokenStorage,
        matchMedia: () => ({ matches: true }),
      }),
      'light'
    );
    assert.equal(getStoredTheme(brokenStorage), null);
  });

  test('saveTheme persists valid themes safely inside try/catch', () => {
    const storage = createMemoryStorage();
    assert.equal(saveTheme('light', storage), true);
    assert.equal(getStoredTheme(storage), 'light');
    assert.equal(saveTheme('invalid', storage), false);

    const brokenStorage = {
      setItem() {
        throw new Error('Quota exceeded');
      },
    };
    assert.equal(saveTheme('dark', brokenStorage), false);
  });

  test('applyTheme sets dataset.theme and meta tags', () => {
    const attrs = new Map();
    const fakeMeta = (name) => ({
      setAttribute(attr, val) {
        attrs.set(`${name}:${attr}`, val);
      },
    });
    const fakeDoc = {
      documentElement: { dataset: {} },
      querySelector(selector) {
        if (selector.includes('theme-color')) {
          return fakeMeta('theme-color');
        }
        if (selector.includes('color-scheme')) {
          return fakeMeta('color-scheme');
        }
        return null;
      },
    };

    assert.equal(applyTheme('light', fakeDoc), 'light');
    assert.equal(fakeDoc.documentElement.dataset.theme, 'light');
    assert.equal(attrs.get('theme-color:content'), '#F3F7FB');
    assert.equal(attrs.get('color-scheme:content'), 'light');

    assert.equal(applyTheme('dark', fakeDoc), 'dark');
    assert.equal(fakeDoc.documentElement.dataset.theme, 'dark');
    assert.equal(attrs.get('theme-color:content'), '#071A2B');
    assert.equal(attrs.get('color-scheme:content'), 'dark');
  });
});
