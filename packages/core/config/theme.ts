export type ThemeName = 'light' | 'dark';
export type ThemePreference = 'system' | ThemeName;

export const THEME_PREFERENCES: ThemePreference[] = ['system', 'dark', 'light'];
export const THEME_STORAGE_KEY = 'app.theme';

// Light values for the legacy keys must stay equal to COLORS in constants.ts.
export const LIGHT_COLORS = {
  primary: '#8B4513',
  onPrimary: '#FFFFFF',
  secondary: '#D2691E',
  accent: '#FF6B35',
  onAccent: '#FFFFFF',
  background: '#FFFFFF',
  backgroundSecondary: '#F5F5F5',
  surface: '#FFFFFF',
  text: '#2C3E50',
  textSecondary: '#5F6F70',
  border: '#E0E0E0',
  success: '#27AE60',
  error: '#E74C3C',
  warning: '#F39C12',
  successSurface: '#D1FAE5',
  onSuccessSurface: '#065F46',
  warningSurface: '#FEF3C7',
  onWarningSurface: '#92400E',
  errorSurface: '#FEE2E2',
  onErrorSurface: '#991B1B',
  infoSurface: '#EFF6FF',
  onInfoSurface: '#1D4ED8',
  shadow: '#000000',
};

export type ThemeColors = { [K in keyof typeof LIGHT_COLORS]: string };

// Provisional until checked against the design reference. In dark mode the
// primary is a lighter coffee so it reads as text/links on dark surfaces,
// which is why onPrimary flips to a dark ink.
export const DARK_COLORS: ThemeColors = {
  primary: '#D2915C',
  onPrimary: '#1C120B',
  secondary: '#F28C38',
  accent: '#FF8A5C',
  onAccent: '#FFFFFF',
  background: '#121212',
  backgroundSecondary: '#2A2A2C',
  surface: '#1C1C1E',
  text: '#F2F2F2',
  textSecondary: '#A1A1A6',
  border: '#38383A',
  success: '#34C77B',
  error: '#FF6B5E',
  warning: '#F5B041',
  successSurface: '#123524',
  onSuccessSurface: '#86EFAC',
  warningSurface: '#3A2C0A',
  onWarningSurface: '#FCD34D',
  errorSurface: '#3D1717',
  onErrorSurface: '#FCA5A5',
  infoSurface: '#14243D',
  onInfoSurface: '#93C5FD',
  shadow: '#000000',
};

export const THEMES: Record<ThemeName, ThemeColors> = { light: LIGHT_COLORS, dark: DARK_COLORS };

export const parseThemePreference = (raw: string | null | undefined): ThemePreference =>
  THEME_PREFERENCES.find(p => p === raw) ?? 'system';

export const resolveTheme = (
  preference: ThemePreference,
  systemScheme: string | null | undefined
): ThemeName => {
  if (preference !== 'system') return preference;
  return systemScheme === 'dark' ? 'dark' : 'light';
};

const toKebab = (key: string): string => key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);

export const themeCssVariable = (key: keyof ThemeColors): string => `--c-${toKebab(key)}`;

export const buildThemeCssVariables = (colors: ThemeColors): string =>
  (Object.keys(colors) as (keyof ThemeColors)[])
    .map(key => `${themeCssVariable(key)}: ${hexToRgbTriplet(colors[key])};`)
    .join('\n');

export const hexToRgbTriplet = (hex: string): string => {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Not a hex color: ${hex}`);
  const digits = match[1];
  const full =
    digits.length === 3
      ? digits
          .split('')
          .map(d => d + d)
          .join('')
      : digits;
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16)).join(' ');
};
