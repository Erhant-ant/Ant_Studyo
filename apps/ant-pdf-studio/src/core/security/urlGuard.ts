const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:']);

export interface UrlValidationResult {
  safe: boolean;
  normalizedUrl: string | null;
  protocol: string | null;
  reason?: string;
}

/**
 * Validates external URLs extracted from untrusted PDFs, DOCX files, or HTML.
 * Rejects javascript:, vbscript:, data:, file:, blob:, and malformed schemes.
 */
export function validateSafeExternalUrl(rawUrl: string): UrlValidationResult {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { safe: false, normalizedUrl: null, protocol: null, reason: 'Empty URL' };
  }
  const cleaned = rawUrl.replace(/[\x00-\x1f\x7f]/g, '').trim();
  if (!cleaned) {
    return { safe: false, normalizedUrl: null, protocol: null, reason: 'Empty URL after sanitization' };
  }

  try {
    const parsed = new URL(cleaned);
    const protocol = parsed.protocol.toLowerCase();
    if (!ALLOWED_EXTERNAL_PROTOCOLS.has(protocol)) {
      return {
        safe: false,
        normalizedUrl: null,
        protocol,
        reason: `Blocked unsafe protocol: ${protocol}`,
      };
    }
    return {
      safe: true,
      normalizedUrl: parsed.toString(),
      protocol,
    };
  } catch {
    return { safe: false, normalizedUrl: null, protocol: null, reason: 'Malformed URL' };
  }
}
