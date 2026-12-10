import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { THEMES, THEME_ROTATION_INTERVAL_MS } from './themes';

const ThemeContext = createContext(null);

function applyThemeToDocument(theme) {
  if (typeof document === 'undefined' || !theme) return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.id);
  root.setAttribute('data-theme-name', theme.name);
  root.setAttribute('data-ui-style', theme.uiKey);

  const entries = Object.entries(theme.cssVars);
  for (let i = 0; i < entries.length; i += 1) {
    const [key, value] = entries[i];
    root.style.setProperty(key, value);
  }
}

export function ThemeProvider({ children, intervalMs = THEME_ROTATION_INTERVAL_MS }) {
  const [themeIndex, setThemeIndex] = useState(0);
  const transitionTimerRef = useRef(null);
  const isFirstPaintRef = useRef(true);

  const activeTheme = THEMES[themeIndex] || THEMES[0];

  // Apply CSS custom properties immediately on mount and on every theme switch
  useLayoutEffect(() => {
    const root = document.documentElement;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!isFirstPaintRef.current && !prefersReducedMotion) {
      root.setAttribute('data-theme-transition', 'active');
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = setTimeout(() => {
        root.removeAttribute('data-theme-transition');
        transitionTimerRef.current = null;
      }, 1050);
    }

    isFirstPaintRef.current = false;
    applyThemeToDocument(activeTheme);
  }, [activeTheme]);

  // Clean up pending transition timeout on unmount
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  // Single global 30-second rotation timer; never reloads or resets app state
  useEffect(() => {
    if (!intervalMs || intervalMs <= 0) return undefined;

    const rotationTimer = setInterval(() => {
      setThemeIndex((prev) => (prev + 1) % THEMES.length);
    }, intervalMs);

    return () => {
      clearInterval(rotationTimer);
    };
  }, [intervalMs]);

  const setThemeById = useCallback((id) => {
    const idx = THEMES.findIndex((t) => t.id === String(id));
    if (idx >= 0) setThemeIndex(idx);
  }, []);

  const nextTheme = useCallback(() => {
    setThemeIndex((prev) => (prev + 1) % THEMES.length);
  }, []);

  const value = useMemo(
    () => ({
      theme: activeTheme,
      themeIndex,
      themes: THEMES,
      setThemeIndex,
      setThemeById,
      nextTheme,
    }),
    [activeTheme, themeIndex, setThemeById, nextTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
