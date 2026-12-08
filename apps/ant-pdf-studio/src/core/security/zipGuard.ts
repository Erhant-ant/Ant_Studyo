import JSZip from 'jszip';
import { archiveEngineRegistry } from '../../engines/archiveRegistry';
import type { ArchiveExtractFilter } from '../../engines/contracts/archiveEngine';

export interface ZipGuardLimits {
  maxEntries: number;
  maxTotalUncompressedBytes: number;
  maxSingleEntryBytes: number;
  maxCompressionRatio: number;
}

export const DEFAULT_ZIP_LIMITS: ZipGuardLimits = {
  maxEntries: 2000,
  maxTotalUncompressedBytes: 100 * 1024 * 1024, // 100 MB
  maxSingleEntryBytes: 50 * 1024 * 1024, // 50 MB
  maxCompressionRatio: 100,
};

export interface ZipAuditSummary {
  entryCount: number;
  totalCompressedBytes: number;
  totalUncompressedBytes: number;
  entries: string[];
}

function toUint8Array(data: ArrayBuffer | Uint8Array): Uint8Array {
  return data instanceof Uint8Array ? data : new Uint8Array(data);
}

/**
 * Opens and audits a ZIP archive (DOCX, UDF, or .antstudio.zip) BEFORE trusting contents.
 * Executes the Rust/WASM binary security pre-audit FIRST (pre-allocation entry count caps,
 * path traversal/Windows device-name rejection, overlapping entry range rejection, constant-RAM
 * real Deflate zip-bomb & CRC-32 verification, and XML `<!ENTITY` XXE guard) before calling
 * `JSZip.loadAsync`, with controlled TypeScript fallback on recoverable Worker init faults.
 */
export async function loadAndAuditZip(
  data: ArrayBuffer | Uint8Array,
  limits: ZipGuardLimits = DEFAULT_ZIP_LIMITS,
): Promise<{ zip: JSZip; audit: ZipAuditSummary }> {
  const bytes = toUint8Array(data);
  const { audit } = await archiveEngineRegistry.auditZip(bytes, limits);
  const zip = await JSZip.loadAsync(bytes);

  return {
    zip,
    audit: {
      entryCount: audit.entryCount,
      totalCompressedBytes: audit.totalCompressedBytes,
      totalUncompressedBytes: audit.totalUncompressedBytes,
      entries: audit.entries,
    },
  };
}

/**
 * Single-pass Rust/WASM security audit + bounded extraction of selected ZIP entries,
 * avoiding a redundant `JSZip.loadAsync` parse for XML-based codecs (ODT, EPUB, XLSX, PPTX).
 */
export async function auditAndExtractZipEntries(
  data: ArrayBuffer | Uint8Array,
  filter?: ArchiveExtractFilter,
  limits: ZipGuardLimits = DEFAULT_ZIP_LIMITS,
): Promise<{ entries: Map<string, Uint8Array>; audit: ZipAuditSummary }> {
  const bytes = toUint8Array(data);
  const res = await archiveEngineRegistry.auditAndExtract(bytes, filter, limits);
  return {
    entries: res.entries,
    audit: {
      entryCount: res.audit.entryCount,
      totalCompressedBytes: res.audit.totalCompressedBytes,
      totalUncompressedBytes: res.audit.totalUncompressedBytes,
      entries: res.audit.entries,
    },
  };
}
