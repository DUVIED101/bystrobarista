import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import React from "react";
import {
  DARK_COLORS,
  LIGHT_COLORS,
  THEME_STORAGE_KEY,
  buildThemeCssVariables,
} from "@bystrobarista/core/config/theme";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { CookieConsent } from "@/components/CookieConsent";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: SITE_NAME,
    template: `%s — ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  metadataBase: new URL(SITE_URL),
  openGraph: {
    type: "website",
    locale: "ru_RU",
    siteName: SITE_NAME,
    url: "/",
  },
  twitter: { card: "summary_large_image" },
  manifest: "/manifest.webmanifest",
  // Favicon and Apple touch icon come from app/icon.png and app/apple-icon.png
  // (Next file conventions); the PWA icons live in the manifest.
  // iOS Safari only offers Web Push to Home Screen installs (16.4+).
  appleWebApp: {
    capable: true,
    title: "БыстроБариста",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#8B4513",
};

const THEME_CSS = `:root{${buildThemeCssVariables(LIGHT_COLORS)}}:root.dark{${buildThemeCssVariables(DARK_COLORS)}}`;

// Runs before first paint so a dark-theme user never sees a light flash.
// Mirrors resolveTheme(): explicit choice wins, otherwise follow the OS.
const THEME_BOOT_SCRIPT = `(function(){try{var p=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(p==="dark"||(p!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark")}}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <Providers>
          {children}
          <CookieConsent />
        </Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
