import type { AppLocale } from "../lib/ipc/schemas";
import { enUS } from "./en-US";
import { trTR } from "./tr-TR";
import type { TranslationCatalog } from "./types";

const catalogs: Record<AppLocale, TranslationCatalog> = {
  "tr-TR": trTR,
  "en-US": enUS,
};

export function getCatalog(locale: AppLocale): TranslationCatalog {
  return catalogs[locale];
}
