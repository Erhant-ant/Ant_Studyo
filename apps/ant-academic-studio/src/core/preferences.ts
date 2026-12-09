import type { AppLocale, ThemeId } from "../lib/ipc/schemas";

export type FontProfile = "academic" | "thesis" | "ui";

export interface UiPreferences {
  locale: AppLocale;
  theme: ThemeId;
  fontProfile: FontProfile;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  rightWidth: number;
}

export const DEFAULT_PREFERENCES: UiPreferences = {
  locale: "tr-TR",
  theme: "emerald-desk",
  fontProfile: "academic",
  leftCollapsed: false,
  rightCollapsed: false,
  rightWidth: 340,
};

export const RIGHT_PANEL_MIN_WIDTH = 280;
export const RIGHT_PANEL_MAX_WIDTH = 520;

const STORAGE_KEY = "ant-academic-studio.ui-preferences.v1";

export function clampRightPanelWidth(width: number): number {
  return Math.min(RIGHT_PANEL_MAX_WIDTH, Math.max(RIGHT_PANEL_MIN_WIDTH, Math.round(width)));
}

export function loadPreferences(): UiPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UiPreferences>;

    const locale: AppLocale = parsed.locale === "en-US" ? "en-US" : "tr-TR";
    const theme: ThemeId =
      parsed.theme === "obsidian-slate" || parsed.theme === "scholarly-paper"
        ? parsed.theme
        : "emerald-desk";
    const fontProfile: FontProfile =
      parsed.fontProfile === "thesis" || parsed.fontProfile === "ui"
        ? parsed.fontProfile
        : "academic";
    const rightWidth =
      typeof parsed.rightWidth === "number" && Number.isFinite(parsed.rightWidth)
        ? clampRightPanelWidth(parsed.rightWidth)
        : DEFAULT_PREFERENCES.rightWidth;

    return {
      locale,
      theme,
      fontProfile,
      leftCollapsed: Boolean(parsed.leftCollapsed),
      rightCollapsed: Boolean(parsed.rightCollapsed),
      rightWidth,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UiPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode restrictions safely
  }
}

export function syncColorSchemeMeta(theme: ThemeId): void {
  const scheme = theme === "obsidian-slate" ? "dark" : "light";
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = scheme;
  }
}
