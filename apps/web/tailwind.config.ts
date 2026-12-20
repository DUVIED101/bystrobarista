import type { Config } from "tailwindcss";
import { RADII, SPACING } from "@bystrobarista/core/config/constants";
import {
  themeCssVariable,
  type ThemeColors,
} from "@bystrobarista/core/config/theme";

// Colors resolve to CSS variables generated from the shared theme tokens
// (see ThemeStyles), so light/dark is a class switch on <html> and opacity
// modifiers like bg-primary/5 keep working.
const token = (key: keyof ThemeColors): string =>
  `rgb(var(${themeCssVariable(key)}) / <alpha-value>)`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        primary: token("primary"),
        "on-primary": token("onPrimary"),
        secondary: token("secondary"),
        accent: token("accent"),
        "on-accent": token("onAccent"),
        page: token("background"),
        surface: token("surface"),
        "bg-secondary": token("backgroundSecondary"),
        ink: token("text"),
        "ink-secondary": token("textSecondary"),
        line: token("border"),
        success: token("success"),
        error: token("error"),
        warning: token("warning"),
        "success-surface": token("successSurface"),
        "on-success-surface": token("onSuccessSurface"),
        "warning-surface": token("warningSurface"),
        "on-warning-surface": token("onWarningSurface"),
        "error-surface": token("errorSurface"),
        "on-error-surface": token("onErrorSurface"),
        "info-surface": token("infoSurface"),
        "on-info-surface": token("onInfoSurface"),
      },
      borderRadius: {
        card: `${RADII.card}px`,
        input: `${RADII.input}px`,
        chip: `${RADII.chipSmall}px`,
      },
      spacing: {
        "bb-xs": `${SPACING.xs}px`,
        "bb-sm": `${SPACING.sm}px`,
        "bb-md": `${SPACING.md}px`,
        "bb-lg": `${SPACING.lg}px`,
        "bb-xl": `${SPACING.xl}px`,
        "bb-xxl": `${SPACING.xxl}px`,
        "bb-xxxl": `${SPACING.xxxl}px`,
      },
    },
  },
  plugins: [],
};

export default config;
