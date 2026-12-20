"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getPlatform } from "@bystrobarista/core/platform";
import {
  THEME_STORAGE_KEY,
  parseThemePreference,
  resolveTheme,
  type ThemeName,
  type ThemePreference,
} from "@bystrobarista/core/config/theme";

type ThemeContextValue = {
  theme: ThemeName;
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  preference: "system",
  setPreference: async () => undefined,
});

const DARK_QUERY = "(prefers-color-scheme: dark)";

const readStoredPreference = (): ThemePreference => {
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
};

const readSystemScheme = (): ThemeName =>
  window.matchMedia(DARK_QUERY).matches ? "dark" : "light";

export function ThemeProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const [preference, setPreferenceState] =
    useState<ThemePreference>(readStoredPreference);
  const [systemScheme, setSystemScheme] = useState<ThemeName>(readSystemScheme);
  const theme = resolveTheme(preference, systemScheme);

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const onChange = (event: MediaQueryListEvent): void =>
      setSystemScheme(event.matches ? "dark" : "light");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const setPreference = useCallback(async (next: ThemePreference) => {
    setPreferenceState(next);
    await getPlatform().storage.setItem(THEME_STORAGE_KEY, next);
  }, []);

  const value = useMemo(
    () => ({ theme, preference, setPreference }),
    [theme, preference, setPreference],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export const useTheme = (): ThemeContextValue => useContext(ThemeContext);
