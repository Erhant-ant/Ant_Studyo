import type { ZipAuditSummary, ZipGuardLimits } from '../../core/security/zipGuard';
import type { EngineId, EngineInfo, EngineOperationOptions } from './pdfContentEngine';

export interface ArchiveAuditLimits extends ZipGuardLimits {
  /** When true (default in Rust/WASM), performs streaming real Deflate & CRC-32 audit. */
  verifyDecompression?: boolean;
  /** When true (default in Rust/WASM), rejects XML entries containing `<!ENTITY`. */
  rejectXmlEntities?: boolean;
}

export interface ArchiveExtractFilter {
  exactNames?: string[];
  prefixes?: string[];
  suffixes?: string[];
}

export interface ArchiveAuditResult {
  audit: ZipAuditSummary & { verifiedDecompression?: boolean };
  engineUsed: EngineId;
  fallbackReason?: string;
  durationMs: number;
  transferOverheadMs: number;
}

export interface ArchiveExtractResult {
  audit: ZipAuditSummary & { verifiedDecompression?: boolean };
  entries: Map<string, Uint8Array>;
  engineUsed: EngineId;
  fallbackReason?: string;
  durationMs: number;
  transferOverheadMs: number;
}

export interface ArchiveEngine {
  readonly id: EngineId;
  initialize(): Promise<EngineInfo>;
  getInfo(): EngineInfo;
  auditZip(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<ArchiveAuditResult>;
  auditAndExtract(
    archiveBytes: Uint8Array,
    filter?: ArchiveExtractFilter,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<ArchiveExtractResult>;
  dispose(): Promise<void>;
}
