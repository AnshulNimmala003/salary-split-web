import { useEffect, useState } from 'react';

/** Light/dark choice, saved in this browser. Until the user picks one, the device setting is followed. */
const KEY = 'theme';
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function savedTheme(): 'light' | 'dark' | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

export function useTheme() {
  const [saved, setSaved] = useState(savedTheme);
  const [systemDark, setSystemDark] = useState(() => darkQuery().matches);

  useEffect(() => {
    const query = darkQuery();
    const onChange = () => setSystemDark(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const isDark = saved ? saved === 'dark' : systemDark;

  const toggle = () => {
    const next = isDark ? 'light' : 'dark';
    setSaved(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private mode can block storage; the theme still applies for this visit.
    }
  };

  return { isDark, toggle };
}
