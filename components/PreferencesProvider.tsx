'use client';

import { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

interface PreferencesContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  liteMode: boolean;
  toggleLiteMode: () => void;
  prefersReducedMotion: boolean;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  liteMode: false,
  toggleLiteMode: () => {},
  prefersReducedMotion: false,
});

const THEME_STORAGE_KEY = 'gramsetu_theme';
const LITE_STORAGE_KEY = 'gramsetu_lite_mode';

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [liteMode, setLiteMode] = useState<boolean>(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    const syncFromDomOrStorage = () => {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === 'dark' || savedTheme === 'light') {
        setThemeState(savedTheme);
        document.documentElement.classList.toggle('dark', savedTheme === 'dark');
      } else if (document.documentElement.classList.contains('dark')) {
        setThemeState('dark');
      } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
        setThemeState('dark');
        document.documentElement.classList.add('dark');
      }
    };

    syncFromDomOrStorage();

    // Observe external class changes on <html> so 3D canvas always matches theme
    const observer = new MutationObserver(() => {
      const isDark = document.documentElement.classList.contains('dark');
      setThemeState(isDark ? 'dark' : 'light');
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    const savedLite = window.localStorage.getItem(LITE_STORAGE_KEY);
    if (savedLite === 'true') {
      setLiteMode(true);
    } else if (savedLite === null && mediaQuery.matches) {
      setLiteMode(true);
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    mediaQuery.addEventListener('change', handleMotionChange);
    return () => {
      observer.disconnect();
      mediaQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  function setTheme(next: ThemeMode) {
    setThemeState(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  }

  function toggleTheme() {
    setTheme(theme === 'light' ? 'dark' : 'light');
  }

  function toggleLiteMode() {
    setLiteMode((prev) => {
      const next = !prev;
      window.localStorage.setItem(LITE_STORAGE_KEY, String(next));
      return next;
    });
  }

  return (
    <PreferencesContext.Provider
      value={{ theme, setTheme, toggleTheme, liteMode, toggleLiteMode, prefersReducedMotion }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
