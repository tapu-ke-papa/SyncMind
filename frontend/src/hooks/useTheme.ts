import { useContext, useState } from 'react';
import {
  applyDocumentTheme,
  readStoredTheme,
  ThemeContext,
  type ThemeContextValue,
  type ThemeMode,
} from '../context/themeContextValue';

/**
 * Consume the active theme context. When rendered in isolated component tests without
 * AppProviders, falls back cleanly to synced document/localStorage state.
 */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  const [fallbackTheme, setFallbackTheme] = useState<ThemeMode>(() => readStoredTheme());

  if (ctx) {
    return ctx;
  }

  return {
    theme: fallbackTheme,
    setTheme: (next: ThemeMode) => {
      setFallbackTheme(next);
      applyDocumentTheme(next);
    },
    toggleTheme: () => {
      setFallbackTheme((prev) => {
        const next = prev === 'dark' ? 'light' : 'dark';
        applyDocumentTheme(next);
        return next;
      });
    },
  };
}
