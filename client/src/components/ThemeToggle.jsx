import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  applyTheme,
  getInitialTheme,
  getStoredTheme,
  saveTheme,
} from '../theme/theme.js';
import './ThemeToggle.css';

function ThemeToggle() {
  const [theme, setTheme] = useState(() => {
    const initial = getInitialTheme();
    applyTheme(initial);
    return initial;
  });

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const media = window.matchMedia('(prefers-color-scheme: light)');
    function handleSystemChange(event) {
      // Only follow OS theme changes while the user has not saved an explicit choice
      if (getStoredTheme() === null) {
        const next = event.matches ? 'light' : 'dark';
        applyTheme(next);
        setTheme(next);
      }
    }

    media.addEventListener('change', handleSystemChange);
    return () => media.removeEventListener('change', handleSystemChange);
  }, []);

  function handleToggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    saveTheme(next);
    applyTheme(next);
    setTheme(next);
  }

  const label =
    theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={handleToggle}
      aria-label={label}
      title={label}
    >
      {theme === 'dark' ? (
        <Sun size={18} aria-hidden="true" />
      ) : (
        <Moon size={18} aria-hidden="true" />
      )}
    </button>
  );
}

export default ThemeToggle;
