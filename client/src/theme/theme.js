export const THEME_STORAGE_KEY = 'krikbuzz.theme';

const THEME_COLORS = {
  dark: '#071A2B',
  light: '#F3F7FB',
};

export function normalizeTheme(value) {
  return value === 'light' ? 'light' : value === 'dark' ? 'dark' : null;
}

export function getStoredTheme(storage = getDefaultStorage()) {
  if (!storage) {
    return null;
  }
  try {
    return normalizeTheme(storage.getItem(THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function getSystemTheme(matchMediaFn = getDefaultMatchMedia()) {
  if (typeof matchMediaFn === 'function') {
    try {
      return matchMediaFn('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark';
    } catch {
      return 'dark';
    }
  }
  return 'dark';
}

export function getInitialTheme({
  storage = getDefaultStorage(),
  matchMedia = getDefaultMatchMedia(),
} = {}) {
  return getStoredTheme(storage) || getSystemTheme(matchMedia);
}

export function saveTheme(theme, storage = getDefaultStorage()) {
  const normalized = normalizeTheme(theme);
  if (!normalized || !storage) {
    return false;
  }
  try {
    storage.setItem(THEME_STORAGE_KEY, normalized);
    return true;
  } catch {
    return false;
  }
}

export function applyTheme(theme, doc = getDefaultDocument()) {
  const normalized = normalizeTheme(theme) || 'dark';
  if (!doc || !doc.documentElement) {
    return normalized;
  }

  doc.documentElement.dataset.theme = normalized;

  const metaThemeColor = doc.querySelector?.('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', THEME_COLORS[normalized]);
  }

  const metaColorScheme = doc.querySelector?.('meta[name="color-scheme"]');
  if (metaColorScheme) {
    metaColorScheme.setAttribute('content', normalized);
  }

  return normalized;
}

function getDefaultStorage() {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getDefaultMatchMedia() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return null;
  }
  return window.matchMedia.bind(window);
}

function getDefaultDocument() {
  if (typeof document === 'undefined') {
    return null;
  }
  return document;
}
