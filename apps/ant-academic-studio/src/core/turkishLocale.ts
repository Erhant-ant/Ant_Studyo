/**
 * Turkish-safe casing utilities preserving `I ↔ ı` and `İ ↔ i` regardless of
 * system/browser default locale settings.
 */
export function toTurkishLower(input: string): string {
  return input.toLocaleLowerCase("tr-TR");
}

export function toTurkishUpper(input: string): string {
  return input.toLocaleUpperCase("tr-TR");
}

export function normalizeTurkishForSearch(input: string): string {
  return toTurkishLower(input.normalize("NFC")).trim();
}
