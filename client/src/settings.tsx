import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { api, ApiError, type Settings } from './api';

type SettingsContextValue = {
  settings: Settings | undefined;
  error: string | null;
  reload: () => void;
  /** Saves the changes; throws ApiError (with per-field messages) if the server refuses them. */
  update: (changes: Partial<Settings>) => Promise<Settings>;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

/**
 * The user's settings (name, salary, split, budget), loaded once and shared by every page, so the greeting
 * and the onboarding check always agree with what was last saved.
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>();
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setError(null);
    api.getSettings().then(setSettings, (e) => setError(e instanceof ApiError ? e.message : 'Could not load your settings.'));
  }, []);

  useEffect(reload, [reload]);

  const update = useCallback(async (changes: Partial<Settings>) => {
    const saved = await api.updateSettings(changes);
    setSettings(saved);
    return saved;
  }, []);

  return <SettingsContext.Provider value={{ settings, error, reload, update }}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
