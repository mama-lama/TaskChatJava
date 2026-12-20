import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ThemeName } from '../types/api';

const STORAGE_KEY = 'taskchat-theme';

export const THEMES: { id: ThemeName; label: string; hint: string }[] = [
  { id: 'light', label: 'Светлая', hint: 'Чистая и воздушная' },
  { id: 'dark', label: 'Тёмная', hint: 'Для уютных вечеров' },
  { id: 'pink', label: 'Пикми', hint: 'Розовая и милая' },
];

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeName(value: string | null): value is ThemeName {
  return value === 'light' || value === 'dark' || value === 'pink';
}

function readInitialTheme(): ThemeName {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isThemeName(stored)) {
      return stored;
    }
  } catch {
    // localStorage may be unavailable
  }
  return 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const setTheme = useCallback((next: ThemeName) => setThemeState(next), []);
  const cycleTheme = useCallback(() => {
    setThemeState((current) => {
      const index = THEMES.findIndex((item) => item.id === current);
      return THEMES[(index + 1) % THEMES.length].id;
    });
  }, []);

  const value = useMemo(() => ({ theme, setTheme, cycleTheme }), [theme, setTheme, cycleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}
