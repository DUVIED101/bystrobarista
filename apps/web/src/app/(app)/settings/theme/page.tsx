"use client";

import React from "react";
import { useTranslation } from "react-i18next";
import { THEME_PREFERENCES } from "@bystrobarista/core/config/theme";
import { useTheme } from "@/components/ThemeProvider";

export default function ThemeSettingsPage(): React.JSX.Element {
  const { t } = useTranslation();
  const { preference, setPreference } = useTheme();

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-bold">{t("settings.theme.title")}</h1>
      <div
        role="radiogroup"
        aria-label={t("settings.theme.title")}
        className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface"
      >
        {THEME_PREFERENCES.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={option === preference}
            onClick={() => void setPreference(option)}
            className="flex min-h-[44px] w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-bg-secondary"
          >
            {t(`settings.theme.${option}`)}
            {option === preference && (
              <span className="font-semibold text-primary">✓</span>
            )}
          </button>
        ))}
      </div>
      <p className="mt-2 px-4 text-xs text-ink-secondary">
        {t("settings.theme.systemHint")}
      </p>
    </div>
  );
}
