# ADR-006: Internationalization (`tr-TR`, `en-US`), Turkish Locale Rules & RTL Readiness

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

Section 27 mandates full Turkish (`tr-TR`) and English (`en-US`) UI coverage from day one, centralized translation files, zero state loss on runtime language switching, accurate Turkish dotted/dotless `I / İ / ı / i` handling in search/sorting/case-folding, Unicode Turkish character preservation in PDF/DOCX exports, and architectural readiness for future languages including RTL scripts (Arabic, etc.).

## Decision

1. **Centralized Typed i18n Registry (`src/i18n/`):**
   - `src/i18n/types.ts` defines the strongly typed `TranslationSchema` interface so missing keys fail TypeScript compilation (`tsc --noEmit`).
   - `src/i18n/tr-TR.ts` and `src/i18n/en-US.ts` implement complete catalogs for menus, toolbars, settings, dialogs, notifications, error messages, keyboard shortcuts, conversion reports, and onboarding guides.
   - `LocaleRegistry` allows registering future locales (`es-ES`, `de-DE`, `fr-FR`, `ku`, `ar`) with `{ code, dir: 'ltr' | 'rtl', label }` metadata without modifying UI components.
2. **RTL & Accessibility Readiness:**
   - Switching locale immediately updates `document.documentElement.lang` and `document.documentElement.dir` without unmounting active PDF tabs or editor state.
   - Layout CSS uses logical properties (`margin-inline`, `padding-inline`, `border-inline-start`, `inset-inline-start`) so RTL mirrors naturally.
3. **Turkish Case-Folding & Search (`src/core/text/turkishLocale.ts`):**
   - Standard JS `.toLowerCase()` maps `I` -> `i` instead of `ı` and produces combining dot artifacts for `İ` (`i\u0307`), breaking Turkish searches like `"İstanbul"` vs `"istanbul"` and `"Işık"` vs `"ışık"`.
   - All document search, citation filtering, and sorting utilities use `toLocaleLowerCase('tr-TR')` (when Turkish locale/mode active) + Unicode NFC normalization (`normalize('NFC')`) and `Intl.Collator('tr-TR')`.
4. **Unicode PDF Export Guarantee:**
   - Standard PDF Type1 Helvetica cannot encode `ğ, Ğ, ş, Ş, ı, İ`. PDF export embeds a bundled open-source Unicode TTF font (Noto Sans, OFL-1.1) via `@pdf-lib/fontkit` so every Turkish character renders crisply and remains copy-searchable in exported PDFs.
