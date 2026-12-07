import JSZip from 'jszip';
import { assertSafeArchiveEntryPath } from './pathGuard';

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

interface InternalZipEntry {
  name: string;
  dir: boolean;
  _data?: {
    compressedSize?: number;
    uncompressedSize?: number;
  };
  async: (type: 'uint8array') => Promise<Uint8Array>;
}

/**
 * Opens and audits a ZIP archive (DOCX or .antstudio.zip) BEFORE trusting contents.
 * Enforces path traversal rejection, entry count caps, total uncompressed byte caps,
 * and compression ratio checks (Zip Bomb protection).
 */
export async function loadAndAuditZip(
  data: ArrayBuffer | Uint8Array,
  limits: ZipGuardLimits = DEFAULT_ZIP_LIMITS,
): Promise<{ zip: JSZip; audit: ZipAuditSummary }> {
  const zip = await JSZip.loadAsync(data);
  const fileNames = Object.keys(zip.files);

  if (fileNames.length > limits.maxEntries) {
    throw new Error(
      `Archive rejected: contains ${fileNames.length} entries (limit: ${limits.maxEntries})`,
    );
  }

  let totalCompressedBytes = 0;
  let totalUncompressedBytes = 0;

  for (const name of fileNames) {
    assertSafeArchiveEntryPath(name);
    const entry = zip.files[name] as unknown as InternalZipEntry;
    if (entry.dir) continue;

    const meta = entry._data;
    const compressedSize = typeof meta?.compressedSize === 'number' ? meta.compressedSize : 0;
    const declaredUncompressed = typeof meta?.uncompressedSize === 'number' ? meta.uncompressedSize : 0;

    if (declaredUncompressed > limits.maxSingleEntryBytes) {
      throw new Error(
        `Archive rejected: entry "${name}" declares ${declaredUncompressed} bytes (limit: ${limits.maxSingleEntryBytes})`,
      );
    }

    if (
      declaredUncompressed > 1024 * 1024 &&
      compressedSize > 0 &&
      declaredUncompressed / compressedSize > limits.maxCompressionRatio
    ) {
      throw new Error(
        `Archive rejected (possible zip bomb): entry "${name}" compression ratio ${(
          declaredUncompressed / compressedSize
        ).toFixed(1)}:1 exceeds ${limits.maxCompressionRatio}:1`,
      );
    }

    totalCompressedBytes += compressedSize;
    totalUncompressedBytes += declaredUncompressed;

    if (totalUncompressedBytes > limits.maxTotalUncompressedBytes) {
      throw new Error(
        `Archive rejected: total uncompressed size ${totalUncompressedBytes} exceeds ${limits.maxTotalUncompressedBytes} bytes`,
      );
    }
  }

  return {
    zip,
    audit: {
      entryCount: fileNames.length,
      totalCompressedBytes,
      totalUncompressedBytes,
      entries: fileNames,
    },
  };
}
