import { Search } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useMemo, useState } from "react";
import { normalizeTurkishForSearch } from "../core/turkishLocale";
import { Dialog, DialogContent } from "../design-system";
import type { TranslationCatalog } from "../i18n/types";

export interface PaletteAction {
  id: string;
  label: string;
  shortcut?: string;
  keywords?: string;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actions: PaletteAction[];
  t: TranslationCatalog;
}

export function CommandPalette({ open, onOpenChange, actions, t }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputId = useId();

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = normalizeTurkishForSearch(query);
    if (!q) return actions;
    return actions.filter((action) => {
      const hay = normalizeTurkishForSearch(`${action.label} ${action.keywords ?? ""}`);
      return hay.includes(q);
    });
  }, [actions, query]);

  useEffect(() => {
    if (activeIndex >= filtered.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, filtered.length]);

  const execute = (action: PaletteAction | undefined) => {
    if (!action) return;
    onOpenChange(false);
    action.onSelect();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      execute(filtered[activeIndex]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t.commandPalette.title}
        description={t.commandPalette.description}
        closeLabel={t.closeLabel}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-3">
          <div>
            <label htmlFor={inputId} className="visually-hidden">
              {t.commandPalette.searchLabel}
            </label>
            <div className="relative">
              <Search
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: "var(--text-secondary)" }}
              />
              <input
                id={inputId}
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t.commandPalette.searchPlaceholder}
                className="min-h-10 w-full rounded-md border py-2 pl-9 pr-3 text-sm"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <p
              className="m-0 rounded-md border border-dashed px-3 py-6 text-center text-xs"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              {t.commandPalette.emptyResult}
            </p>
          ) : (
            <ul
              className="m-0 max-h-72 list-none space-y-1 overflow-y-auto p-0"
              aria-label={t.commandPalette.title}
            >
              {filtered.map((action, index) => {
                const isSelected = index === activeIndex;
                return (
                  <li key={action.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => execute(action)}
                      className="flex min-h-9 w-full items-center justify-between gap-3 rounded-md px-3 py-1.5 text-left text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: isSelected ? "var(--bg-accent-soft)" : "transparent",
                        color: isSelected ? "var(--text-accent)" : "var(--text-primary)",
                      }}
                    >
                      <span>{action.label}</span>
                      {action.shortcut && (
                        <kbd
                          className="rounded border px-1.5 py-0.5 text-[10px] tabular-nums"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {action.shortcut}
                        </kbd>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
