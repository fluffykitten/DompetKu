// ============================================================
// DompetKu - Theme Context
// ============================================================

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACCENT_PRESETS, AccentKey, ColorScheme, getThemeColors } from './colors';
import { ThemeMode } from '../types';

interface ThemeContextType {
  mode: ThemeMode;
  accent: AccentKey;
  colors: ColorScheme;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  setAccent: (accent: AccentKey) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const THEME_STORAGE_KEY = '@dompetku_theme_mode';
export const ACCENT_STORAGE_KEY = '@dompetku_accent_color';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('light');
  const [accent, setAccentState] = useState<AccentKey>('purple');

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(THEME_STORAGE_KEY),
      AsyncStorage.getItem(ACCENT_STORAGE_KEY),
    ])
      .then(([savedMode, savedAccent]) => {
        if (savedMode === 'dark' || savedMode === 'light') {
          setMode(savedMode);
        }
        if (savedAccent && savedAccent in ACCENT_PRESETS) {
          setAccentState(savedAccent as AccentKey);
        }
      })
      .catch(() => {});
  }, []);

  const colors = useMemo(() => getThemeColors(mode, accent), [mode, accent]);

  const toggleTheme = useCallback(() => {
    setMode((prev) => {
      const newMode = prev === 'light' ? 'dark' : 'light';
      AsyncStorage.setItem(THEME_STORAGE_KEY, newMode).catch(() => {});
      return newMode;
    });
  }, []);

  const setTheme = useCallback((newMode: ThemeMode) => {
    setMode(newMode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, newMode).catch(() => {});
  }, []);

  const setAccent = useCallback((newAccent: AccentKey) => {
    setAccentState(newAccent);
    AsyncStorage.setItem(ACCENT_STORAGE_KEY, newAccent).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({ mode, accent, colors, toggleTheme, setTheme, setAccent }),
    [mode, accent, colors, toggleTheme, setTheme, setAccent]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
