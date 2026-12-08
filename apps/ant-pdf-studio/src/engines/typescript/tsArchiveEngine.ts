import JSZip from 'jszip';
import { assertSafeArchiveEntryPath } from '../../core/security/pathGuard';
import { DEFAULT_ZIP_LIMITS } from '../../core/security/zipGuard';
import {
  EngineError,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import type {
  ArchiveAuditLimits,
  ArchiveAuditResult,
  ArchiveEngine,
  ArchiveExtractFilter,
  ArchiveExtractResult,
} from '../contracts/archiveEngine';

interface InternalZipEntry {
  name: string;
  dir: boolean;
  _data?: {
    compressedSize?: number;
    uncompressedSize?: number;
  };
  async: (type: 'uint8array') => Promise<Uint8Array>;
}

function matchesFilter(name: string, filter?: ArchiveExtractFilter): boolean {
  if (!filter) return true;
  const exact = filter.exactNames ?? [];
  const prefixes = filter.prefixes ?? [];
  const suffixes = filter.suffixes ?? [];
  if (exact.length === 0 && prefixes.length === 0 && suffixes.length === 0) return true;
  if (exact.includes(name)) return true;
  if (prefixes.some((p) => name.startsWith(p))) return true;
  const lower = name.toLowerCase();
  if (suffixes.some((s) => lower.endsWith(s.toLowerCase()))) return true;
  return false;
}

/**
 * TypeScript (`JSZip`) baseline & Section 9 controlled-fallback archive engine.
 */
export class TypeScriptArchiveEngine implements ArchiveEngine {
  readonly id = 'typescript' as const;

  async initialize(): Promise<EngineInfo> {
    return this.getInfo();
  }

  getInfo(): EngineInfo {
    return {
      id: 'typescript',
      name: 'jszip-typescript-archive',
      version: '3.10.1',
      capabilities: ['zip-audit-declared-header', 'zip-extract'],
      initialized: true,
      initDurationMs: 0,
      usesWorker: false,
    };
  }

  private async loadAndValidate(
    archiveBytes: Uint8Array,
    limits: ArchiveAuditLimits = DEFAULT_ZIP_LIMITS,
  ): Promise<{
    zip: JSZip;
    audit: {
      entryCount: number;
      totalCompressedBytes: number;
      totalUncompressedBytes: number;
      verifiedDecompression: boolean;
      entries: string[];
    };
  }> {
    const zip = await JSZip.loadAsync(archiveBytes);
    const fileNames = Object.keys(zip.files);

    if (fileNames.length > limits.maxEntries) {
      throw new EngineError(
        'ZIP_BOMB',
        'typescript',
        `Archive rejected: contains ${fileNames.length} entries (limit: ${limits.maxEntries})`,
      );
    }

    let totalCompressedBytes = 0;
    let totalUncompressedBytes = 0;

    for (const name of fileNames) {
      try {
        assertSafeArchiveEntryPath(name);
      } catch (err) {
        throw new EngineError(
          'UNSAFE_ARCHIVE_PATH',
          'typescript',
          err instanceof Error ? err.message : String(err),
        );
      }
      const entry = zip.files[name] as unknown as InternalZipEntry;
      if (entry.dir) continue;

      const meta = entry._data;
      const compressedSize = typeof meta?.compressedSize === 'number' ? meta.compressedSize : 0;
      const declaredUncompressed =
        typeof meta?.uncompressedSize === 'number' ? meta.uncompressedSize : 0;

      if (declaredUncompressed > limits.maxSingleEntryBytes) {
        throw new EngineError(
          'ZIP_BOMB',
          'typescript',
          `Archive rejected: entry "${name}" declares ${declaredUncompressed} bytes (limit: ${limits.maxSingleEntryBytes})`,
        );
      }

      if (
        declaredUncompressed > 1024 * 1024 &&
        compressedSize > 0 &&
        declaredUncompressed / compressedSize > limits.maxCompressionRatio
      ) {
        throw new EngineError(
          'ZIP_BOMB',
          'typescript',
          `Archive rejected (possible zip bomb): entry "${name}" compression ratio ${(
            declaredUncompressed / compressedSize
          ).toFixed(1)}:1 exceeds ${limits.maxCompressionRatio}:1`,
        );
      }

      totalCompressedBytes += compressedSize;
      totalUncompressedBytes += declaredUncompressed;

      if (totalUncompressedBytes > limits.maxTotalUncompressedBytes) {
        throw new EngineError(
          'ZIP_BOMB',
          'typescript',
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
        verifiedDecompression: false,
        entries: fileNames,
      },
    };
  }

  async auditZip(
    archiveBytes: Uint8Array,
    limits: ArchiveAuditLimits = DEFAULT_ZIP_LIMITS,
    options?: EngineOperationOptions,
  ): Promise<ArchiveAuditResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Archive audit cancelled.');
    }
    const t0 = performance.now();
    const { audit } = await this.loadAndValidate(archiveBytes, limits);
    return {
      audit,
      engineUsed: 'typescript',
      durationMs: Number((performance.now() - t0).toFixed(3)),
      transferOverheadMs: 0,
    };
  }

  async auditAndExtract(
    archiveBytes: Uint8Array,
    filter?: ArchiveExtractFilter,
    limits: ArchiveAuditLimits = DEFAULT_ZIP_LIMITS,
    options?: EngineOperationOptions,
  ): Promise<ArchiveExtractResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Archive extract cancelled.');
    }
    const t0 = performance.now();
    const { zip, audit } = await this.loadAndValidate(archiveBytes, limits);
    const entries = new Map<string, Uint8Array>();

    for (const name of audit.entries) {
      const entry = zip.files[name];
      if (!entry || entry.dir) continue;
      if (!matchesFilter(name, filter)) continue;
      entries.set(name, await entry.async('uint8array'));
    }

    return {
      audit,
      entries,
      engineUsed: 'typescript',
      durationMs: Number((performance.now() - t0).toFixed(3)),
      transferOverheadMs: 0,
    };
  }

  async dispose(): Promise<void> {
    // Stateless TS fallback.
  }
}
