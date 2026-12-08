import type { JSONContent } from '@tiptap/core';
import { sanitizeHtmlToString } from '../security/htmlSanitizer';
import { DEFAULT_PAGE_SETUP, type PageSetupConfig } from '../storage/types';
import { formatCodecRegistry } from '../../engines/formatCodecRegistry';

export interface ParsedUdfDocument {
  html: string;
  plainText: string;
  pageSetup: PageSetupConfig;
  formatId: string;
  hasElectronicSignature: boolean;
  warnings: string[];
}

/**
 * Safely opens and parses a Turkish Ministry of Justice UYAP Document Format (`.udf`) archive.
 * - Powered by the hybrid Rust/WASM `ant-formats` engine (off-main-thread Web Worker) with
 *   Section 9 controlled TypeScript (`JSZip` + `DOMParser`) fallback.
 * - Single-pass `ant-archive` ZIP security audit (Zip Bomb, spoofed header, path traversal, overlap, XXE).
 * - Detects UYAP e-İmza / CAdES (`sign.sgn` / `*.sgn`) and alerts the user transparently.
 * - Reconstructs full Turkish paragraphs, alignments, styles, safe raster images, and tables
 *   (with colspan/rowspan) via exact UTF-16 `startOffset`/`length` without allocating a main-thread DOM tree.
 * - Applies DOMPurify (`sanitizeHtmlToString`) defense-in-depth on the TypeScript boundary.
 */
export async function importUdfEditable(data: ArrayBuffer | Uint8Array): Promise<ParsedUdfDocument> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const { document } = await formatCodecRegistry.parseUdf(bytes);
  const safeHtml = sanitizeHtmlToString(document.html || '<p></p>');
  const plainText = document.plainText.trim()
    ? document.plainText
    : safeHtml
        .replace(/<\/(p|tr|h[1-6]|li)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .trim();

  return {
    html: safeHtml || '<p></p>',
    plainText,
    pageSetup: document.pageSetup,
    formatId: document.formatId,
    hasElectronicSignature: document.hasElectronicSignature,
    warnings: document.warnings,
  };
}

/**
 * Exports Tiptap/ProseMirror Working Editor JSON into a genuine, UYAP Doküman Editörü-compatible
 * `.udf` ZIP archive (`format_id="1.8"`) with exact UTF-16 `startOffset` and `length` offsets,
 * Turkish Unicode preservation, styles, alignments, and full table structures.
 * Powered by the hybrid Rust/WASM `ant-formats` DEFLATE ZIP builder with controlled TS fallback.
 */
export async function exportEditorToUdf(
  docJson: JSONContent,
  pageSetup: PageSetupConfig = DEFAULT_PAGE_SETUP,
): Promise<Uint8Array> {
  const { bytes } = await formatCodecRegistry.buildUdf(docJson, pageSetup);
  return bytes;
}
