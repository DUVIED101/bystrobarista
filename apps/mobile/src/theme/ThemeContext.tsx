import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Appearance, StatusBar, StyleSheet, useColorScheme } from 'react-native';
import { getPlatform } from '@bystrobarista/core/platform';
import {
  LIGHT_COLORS,
  THEMES,
  THEME_STORAGE_KEY,
  parseThemePreference,
  resolveTheme,
  type ThemeColors,
  type ThemeName,
  type ThemePreference,
} from '@bystrobarista/core/config/theme';

type ThemeContextValue = {
  theme: ThemeName;
  preference: ThemePreference;
  colors: ThemeColors;
  setPreference: (next: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  preference: 'system',
  colors: LIGHT_COLORS,
  setPreference: async () => undefined,
});

// Overriding the app-level appearance also flips native UI the JS theme
// can't reach: date pickers, alerts, action sheets, the keyboard.
const applyAppearance = (preference: ThemePreference): void => {
  Appearance.setColorScheme(preference === 'system' ? null : preference);
};

export const loadThemePreference = async (): Promise<ThemePreference> => {
  let preference: ThemePreference = 'system';
  try {
    preference = parseThemePreference(await getPlatform().storage.getItem(THEME_STORAGE_KEY));
  } catch (error) {
    console.warn('theme preference load failed', error);
  }
  applyAppearance(preference);
  return preference;
};

type ThemeProviderProps = {
  initialPreference: ThemePreference;
  children: React.ReactNode;
};

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ initialPreference, children }) => {
  const [preference, setPreferenceState] = useState<ThemePreference>(initialPreference);
  const systemScheme = useColorScheme();
  const theme = resolveTheme(preference, systemScheme);

  const setPreference = useCallback(async (next: ThemePreference) => {
    setPreferenceState(next);
    applyAppearance(next);
    try {
      await getPlatform().storage.setItem(THEME_STORAGE_KEY, next);
    } catch (error) {
      console.warn('theme preference save failed', error);
    }
  }, []);

  const value = useMemo(
    () => ({ theme, preference, colors: THEMES[theme], setPreference }),
    [theme, preference, setPreference]
  );

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar
        barStyle={theme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={value.colors.background}
      />
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextValue => useContext(ThemeContext);

export const useThemeColors = (): ThemeColors => useContext(ThemeContext).colors;

export const makeStyles = <T extends StyleSheet.NamedStyles<T>>(
  factory: (colors: ThemeColors) => T | StyleSheet.NamedStyles<T>
): (() => T) => {
  const cache = new Map<ThemeColors, T>();
  return () => {
    const colors = useThemeColors();
    const cached = cache.get(colors);
    if (cached) return cached;
    const styles = StyleSheet.create(factory(colors)) as T;
    cache.set(colors, styles);
    return styles;
  };
};
