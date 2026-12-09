import { Check, RotateCcw } from "lucide-react";
import type { FontProfile } from "../core/preferences";
import { Button, Dialog, DialogClose, DialogContent } from "../design-system";
import type { TranslationCatalog } from "../i18n/types";
import type { AppLocale, ThemeId } from "../lib/ipc/schemas";

export interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  locale: AppLocale;
  onLocaleChange: (locale: AppLocale) => void;
  fontProfile: FontProfile;
  onFontProfileChange: (profile: FontProfile) => void;
  onResetLayout: () => void;
  t: TranslationCatalog;
}

const THEME_SWATCHES: Array<{
  id: ThemeId;
  bg: string;
  surface: string;
  accent: string;
}> = [
  { id: "emerald-desk", bg: "#f7f9f8", surface: "#ffffff", accent: "#087f5b" },
  { id: "obsidian-slate", bg: "#111816", surface: "#16201d", accent: "#34d399" },
  { id: "scholarly-paper", bg: "#f2efe9", surface: "#faf8f3", accent: "#0a6b4e" },
];

export function SettingsDialog({
  open,
  onOpenChange,
  theme,
  onThemeChange,
  locale,
  onLocaleChange,
  fontProfile,
  onFontProfileChange,
  onResetLayout,
  t,
}: SettingsDialogProps) {
  const themeCopy: Record<ThemeId, { name: string; desc: string }> = {
    "emerald-desk": { name: t.themes.emeraldDesk, desc: t.themes.emeraldDeskDesc },
    "obsidian-slate": { name: t.themes.obsidianSlate, desc: t.themes.obsidianSlateDesc },
    "scholarly-paper": { name: t.themes.scholarlyPaper, desc: t.themes.scholarlyPaperDesc },
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t.settings.title}
        description={t.settings.description}
        closeLabel={t.closeLabel}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-5">
          <fieldset className="m-0 border-0 p-0">
            <legend
              className="mb-2 text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.settings.themeSection}
            </legend>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {THEME_SWATCHES.map((swatch) => {
                const active = theme === swatch.id;
                const copy = themeCopy[swatch.id];
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onThemeChange(swatch.id)}
                    className="flex flex-col rounded-md border p-3 text-left cursor-pointer"
                    style={{
                      borderColor: active ? "var(--brand-primary)" : "var(--border-subtle)",
                      backgroundColor: active ? "var(--bg-accent-soft)" : "var(--bg-panel)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1" aria-hidden="true">
                        <span
                          className="h-4 w-4 rounded-sm border"
                          style={{
                            backgroundColor: swatch.bg,
                            borderColor: "var(--border-strong)",
                          }}
                        />
                        <span
                          className="h-4 w-4 rounded-sm border"
                          style={{
                            backgroundColor: swatch.surface,
                            borderColor: "var(--border-strong)",
                          }}
                        />
                        <span
                          className="h-4 w-4 rounded-sm"
                          style={{ backgroundColor: swatch.accent }}
                        />
                      </div>
                      {active && (
                        <Check
                          size={14}
                          aria-hidden="true"
                          style={{ color: "var(--text-accent)" }}
                        />
                      )}
                    </div>
                    <span className="text-xs font-semibold">{copy.name}</span>
                    <span
                      className="mt-0.5 text-[11px] leading-snug"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {copy.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <fieldset className="m-0 border-0 p-0">
              <legend
                className="mb-2 text-xs font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.settings.languageSection}
              </legend>
              <div className="flex gap-2">
                <Button
                  variant={locale === "tr-TR" ? "primary" : "secondary"}
                  size="sm"
                  aria-pressed={locale === "tr-TR"}
                  onClick={() => onLocaleChange("tr-TR")}
                >
                  Türkçe (tr-TR)
                </Button>
                <Button
                  variant={locale === "en-US" ? "primary" : "secondary"}
                  size="sm"
                  aria-pressed={locale === "en-US"}
                  onClick={() => onLocaleChange("en-US")}
                >
                  English (en-US)
                </Button>
              </div>
            </fieldset>

            <fieldset className="m-0 border-0 p-0">
              <legend
                className="mb-2 text-xs font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.settings.layoutSection}
              </legend>
              <Button variant="secondary" size="sm" onClick={onResetLayout}>
                <RotateCcw size={13} aria-hidden="true" />
                {t.settings.resetLayout}
              </Button>
            </fieldset>
          </div>

          <fieldset className="m-0 border-0 p-0">
            <legend
              className="mb-2 text-xs font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.settings.fontSection}
            </legend>
            <div className="flex flex-wrap gap-2">
              {(["academic", "thesis", "ui"] as const).map((fp) => (
                <Button
                  key={fp}
                  variant={fontProfile === fp ? "primary" : "secondary"}
                  size="sm"
                  aria-pressed={fontProfile === fp}
                  onClick={() => onFontProfileChange(fp)}
                >
                  {t.fonts[fp]}
                </Button>
              ))}
            </div>
          </fieldset>

          <div
            className="flex justify-end border-t pt-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <DialogClose asChild>
              <Button variant="primary" size="sm">
                {t.settings.doneButton}
              </Button>
            </DialogClose>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
