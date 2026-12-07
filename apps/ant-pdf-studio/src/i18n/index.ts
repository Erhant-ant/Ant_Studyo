import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { trTR } from './tr-TR';
import { enUS } from './en-US';
import type { LocaleCode, LocaleDefinition, TranslationMessages } from './types';

export type { LocaleCode, LocaleDefinition, TranslationMessages };

const registry = new Map<string, LocaleDefinition>([
  ['tr-TR', { code: 'tr-TR', lang: 'tr', dir: 'ltr', nativeName: 'Türkçe', messages: trTR }],
  ['en-US', { code: 'en-US', lang: 'en', dir: 'ltr', nativeName: 'English', messages: enUS }],
]);

/** Extensibility hook for adding future languages (including RTL scripts like Arabic) */
export function registerLocale(def: LocaleDefinition): void {
  registry.set(def.code, def);
}

export function getRegisteredLocales(): LocaleDefinition[] {
  return Array.from(registry.values());
}

export function getLocaleDefinition(code: string): LocaleDefinition {
  return registry.get(code) ?? registry.get('tr-TR')!;
}

export function formatMessage(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_m, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : `{${key}}`,
  );
}

interface I18nContextValue {
  locale: LocaleCode;
  dir: 'ltr' | 'rtl';
  t: TranslationMessages;
  setLocale: (code: LocaleCode) => void;
  format: typeof formatMessage;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{
  initialLocale?: LocaleCode;
  onLocaleChange?: (locale: LocaleCode) => void;
  children: React.ReactNode;
}> = ({ initialLocale = 'tr-TR', onLocaleChange, children }) => {
  const [locale, setLocaleState] = useState<LocaleCode>(initialLocale);

  const def = getLocaleDefinition(locale);

  useEffect(() => {
    document.documentElement.lang = def.lang;
    document.documentElement.dir = def.dir;
  }, [def.lang, def.dir]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir: def.dir,
      t: def.messages,
      setLocale: (next: LocaleCode) => {
        setLocaleState(next);
        onLocaleChange?.(next);
      },
      format: formatMessage,
    }),
    [locale, def, onLocaleChange],
  );

  return React.createElement(I18nContext.Provider, { value }, children);
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
