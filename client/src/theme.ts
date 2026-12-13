import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { useCallback, useEffect, useState } from 'react';

/**
 * Light or dark mode. The user's choice is saved; until they make one, the device's setting is followed
 * (and followed live if it changes). index.html applies the same rule before the first paint.
 */
export type Theme = 'light' | 'dark';

const KEY = 'theme';
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)');

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  // In the phone app, light status-bar icons on dark, dark icons on light.
  if (Capacitor.isNativePlatform()) {
    SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => savedTheme() ?? (systemDark().matches ? 'dark' : 'light'));

  useEffect(() => apply(theme), [theme]);

  // Follow the device while the user hasn't chosen.
  useEffect(() => {
    const query = systemDark();
    const onChange = () => {
      if (!savedTheme()) setTheme(query.matches ? 'dark' : 'light');
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Private mode or storage full: the switch still works for this visit.
      }
      return next;
    });
  }, []);

  return { theme, toggle };
}
