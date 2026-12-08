/**
 * Neutralizes CSV / Spreadsheet Formula Injection (DDE / CWE-1236) when exporting
 * untrusted PDF/user strings to CSV files that may be opened in Microsoft Excel or LibreOffice Calc.
 * Plain numeric negative values (e.g. "-42.5") are preserved cleanly.
 */
export function neutralizeSpreadsheetFormula(value: string): string {
  const s = String(value ?? '');
  if (!s) return s;
  const first = s[0];
  if (first === '=' || first === '+' || first === '@' || first === '\t' || first === '\r') {
    return `'${s}`;
  }
  if (first === '-' && !/^-\d+(?:[.,]\d+)?$/.test(s.trim())) {
    return `'${s}`;
  }
  return s;
}

export function escapeSafeCsvCell(value: string): string {
  const safe = neutralizeSpreadsheetFormula(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
