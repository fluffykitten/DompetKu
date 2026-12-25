// ============================================================
// DompetKu - Color Palette & Accent Presets
// ============================================================

export type AccentKey = 'purple' | 'emerald' | 'blue' | 'rose' | 'amber';

export interface AccentShade {
  primary: `#${string}`;
  primaryLight: `#${string}`;
  primaryDark: `#${string}`;
  gradientStart: `#${string}`;
  gradientEnd: `#${string}`;
}

export const ACCENT_PRESETS: Record<
  AccentKey,
  { key: AccentKey; light: AccentShade; dark: AccentShade }
> = {
  purple: {
    key: 'purple',
    light: {
      primary: '#6C63FF',
      primaryLight: '#8B85FF',
      primaryDark: '#5A52E0',
      gradientStart: '#6C63FF',
      gradientEnd: '#8B85FF',
    },
    dark: {
      primary: '#8B85FF',
      primaryLight: '#A5A0FF',
      primaryDark: '#6C63FF',
      gradientStart: '#5A52E0',
      gradientEnd: '#8B85FF',
    },
  },
  emerald: {
    key: 'emerald',
    light: {
      primary: '#10B981',
      primaryLight: '#34D399',
      primaryDark: '#059669',
      gradientStart: '#059669',
      gradientEnd: '#10B981',
    },
    dark: {
      primary: '#34D399',
      primaryLight: '#6EE7B7',
      primaryDark: '#10B981',
      gradientStart: '#059669',
      gradientEnd: '#10B981',
    },
  },
  blue: {
    key: 'blue',
    light: {
      primary: '#2563EB',
      primaryLight: '#60A5FA',
      primaryDark: '#1D4ED8',
      gradientStart: '#1D4ED8',
      gradientEnd: '#3B82F6',
    },
    dark: {
      primary: '#60A5FA',
      primaryLight: '#93C5FD',
      primaryDark: '#3B82F6',
      gradientStart: '#1D4ED8',
      gradientEnd: '#3B82F6',
    },
  },
  rose: {
    key: 'rose',
    light: {
      primary: '#E11D48',
      primaryLight: '#FB7185',
      primaryDark: '#BE123C',
      gradientStart: '#BE123C',
      gradientEnd: '#F43F5E',
    },
    dark: {
      primary: '#FB7185',
      primaryLight: '#FDA4AF',
      primaryDark: '#F43F5E',
      gradientStart: '#BE123C',
      gradientEnd: '#F43F5E',
    },
  },
  amber: {
    key: 'amber',
    light: {
      primary: '#D97706',
      primaryLight: '#FBBF24',
      primaryDark: '#B45309',
      gradientStart: '#B45309',
      gradientEnd: '#F59E0B',
    },
    dark: {
      primary: '#FBBF24',
      primaryLight: '#FCD34D',
      primaryDark: '#F59E0B',
      gradientStart: '#B45309',
      gradientEnd: '#F59E0B',
    },
  },
};

export const ACCENT_KEYS: AccentKey[] = ['purple', 'emerald', 'blue', 'rose', 'amber'];

export const Colors = {
  light: {
    primary: '#6C63FF',
    primaryLight: '#8B85FF',
    primaryDark: '#5A52E0',
    income: '#00C897',
    incomeLight: '#E8FFF8',
    expense: '#FF6B6B',
    expenseLight: '#FFF0F0',
    background: '#F6F7FB',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFFFF',
    card: '#FFFFFF',
    text: '#1A1A2E',
    textSecondary: '#64748B',
    textLight: '#94A3B8',
    border: '#E6E8F0',
    borderLight: '#EEF0F6',
    shadow: 'rgba(15, 23, 42, 0.06)',
    tabBar: '#FFFFFF',
    tabBarBorder: '#E6E8F0',
    modalBackground: 'rgba(15, 23, 42, 0.48)',
    inputBackground: '#F1F3F9',
    chipBackground: '#F1F3F9',
    chipActiveBackground: '#6C63FF',
    chipText: '#64748B',
    chipActiveText: '#FFFFFF',
    danger: '#EF4444',
    warning: '#F59E0B',
    success: '#10B981',
    gradientStart: '#6C63FF',
    gradientEnd: '#8B85FF',
    cash: '#10B981',
    bank: '#3B82F6',
    ewallet: '#F59E0B',
  },
  dark: {
    primary: '#8B85FF',
    primaryLight: '#A5A0FF',
    primaryDark: '#6C63FF',
    income: '#00E5A8',
    incomeLight: '#0A2922',
    expense: '#FF8585',
    expenseLight: '#2A161A',
    background: '#0B0D14',
    surface: '#141824',
    surfaceElevated: '#1E2436',
    card: '#141824',
    text: '#F3F5FA',
    textSecondary: '#94A3B8',
    textLight: '#64748B',
    border: '#232A3E',
    borderLight: '#1C2233',
    shadow: 'rgba(0, 0, 0, 0.35)',
    tabBar: '#141824',
    tabBarBorder: '#232A3E',
    modalBackground: 'rgba(0, 0, 0, 0.72)',
    inputBackground: '#1E2436',
    chipBackground: '#1E2436',
    chipActiveBackground: '#8B85FF',
    chipText: '#94A3B8',
    chipActiveText: '#FFFFFF',
    danger: '#EF4444',
    warning: '#F59E0B',
    success: '#10B981',
    gradientStart: '#5A52E0',
    gradientEnd: '#8B85FF',
    cash: '#10B981',
    bank: '#3B82F6',
    ewallet: '#F59E0B',
  },
};

export type ColorScheme = typeof Colors.light;

export const getThemeColors = (mode: 'light' | 'dark', accent: AccentKey): ColorScheme => {
  const base = mode === 'light' ? Colors.light : Colors.dark;
  const preset = (ACCENT_PRESETS[accent] || ACCENT_PRESETS.purple)[mode];
  return {
    ...base,
    primary: preset.primary,
    primaryLight: preset.primaryLight,
    primaryDark: preset.primaryDark,
    gradientStart: preset.gradientStart,
    gradientEnd: preset.gradientEnd,
    chipActiveBackground: preset.primary,
  };
};
