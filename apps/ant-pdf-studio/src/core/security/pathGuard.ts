const WINDOWS_RESERVED_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9',
]);

/**
 * Validates an archive entry path against path traversal, absolute paths,
 * drive prefixes, null bytes, and OS reserved names.
 */
export function isSafeArchiveEntryPath(entryPath: string): boolean {
  if (!entryPath || entryPath.length > 512) return false;
  if (entryPath.includes('\0')) return false;
  if (/^[a-zA-Z]:/.test(entryPath)) return false;
  if (entryPath.startsWith('/') || entryPath.startsWith('\\')) return false;

  const normalized = entryPath.replace(/\\/g, '/');
  const segments = normalized.split('/').filter((s) => s.length > 0);
  if (segments.length === 0) return false;

  for (const seg of segments) {
    if (seg === '.' || seg === '..') return false;
    // Check control chars
    if (/[\x00-\x1f\x7f]/.test(seg)) return false;
    const base = seg.split('.')[0].toUpperCase();
    if (WINDOWS_RESERVED_NAMES.has(base)) return false;
  }
  return true;
}

export function assertSafeArchiveEntryPath(entryPath: string): void {
  if (!isSafeArchiveEntryPath(entryPath)) {
    throw new Error(`Unsafe archive entry path rejected: "${entryPath.slice(0, 120)}"`);
  }
}

/**
 * Produces a safe cross-platform filename while preserving Unicode/Turkish characters.
 */
export function sanitizeFilename(rawName: string, fallback = 'document'): string {
  const trimmed = rawName
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\.{2,}/g, '.')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');

  if (!trimmed) return fallback;
  const stem = trimmed.split('.')[0].toUpperCase();
  if (WINDOWS_RESERVED_NAMES.has(stem)) {
    return `_${trimmed}`;
  }
  return trimmed.slice(0, 180);
}
