import type { PagePlanItem, PdfSecurityAuditReport } from '../../core/pdf/pdfTools';
import {
  EngineError,
  type EngineErrorCode,
  type EngineId,
  type EngineInfo,
  type EngineOperationOptions,
} from './pdfContentEngine';

export interface PdfMergeOptions {
  deduplicateResources?: boolean;
  compressStreams?: boolean;
  useObjectStreams?: boolean;
}

export interface PdfOptimizeOptions {
  deduplicateResources?: boolean;
  compressStreams?: boolean;
  useObjectStreams?: boolean;
}

export interface PdfOperationResult {
  bytes: Uint8Array;
  engineUsed: EngineId;
  fallbackReason?: string;
  durationMs: number;
  transferOverheadMs: number;
  pageCount: number;
  originalBytes: number;
  outputBytes: number;
  deduplicatedObjects: number;
  compressedStreams: number;
  removedOrphans: number;
}

export interface PdfSecurityInspectionResult {
  report: PdfSecurityAuditReport;
  engineUsed: EngineId;
  fallbackReason?: string;
  durationMs: number;
  transferOverheadMs: number;
}

export interface PdfOperationsEngine {
  readonly id: EngineId;
  initialize(): Promise<EngineInfo>;
  getInfo(): EngineInfo;
  mergePdfs(
    sources: Uint8Array[],
    options?: PdfMergeOptions & EngineOperationOptions,
  ): Promise<PdfOperationResult>;
  extractPages(
    sourceBytes: Uint8Array,
    oneBasedPages: number[],
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult>;
  rebuildPagePlan(
    sourceBytes: Uint8Array,
    plan: PagePlanItem[],
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult>;
  optimizePdf(
    sourceBytes: Uint8Array,
    options?: PdfOptimizeOptions & EngineOperationOptions,
  ): Promise<PdfOperationResult>;
  inspectSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<PdfSecurityInspectionResult>;
  sanitizeSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult>;
  dispose(): Promise<void>;
}

/**
 * Translates structured JSON `AntError` strings emitted by `ant-wasm` into typed `EngineError`s
 * so the Controlled Fallback coordinator NEVER masks security/domain errors (EncryptedPdf,
 * InputTooLarge, InvalidPageSelection, CyclicReferenceDetected) as recoverable transport failures.
 */
export function parseRustEngineError(err: unknown, engineId: EngineId = 'rust-wasm'): EngineError {
  if (err instanceof EngineError) return err;
  const raw = err instanceof Error ? err.message : String(err);

  try {
    const parsed = JSON.parse(raw) as { code?: string; detail?: Record<string, unknown> };
    if (parsed && typeof parsed.code === 'string') {
      const codeMap: Record<string, EngineErrorCode> = {
        EncryptedPdf: 'ENCRYPTED_PDF',
        InputTooLarge: 'INPUT_TOO_LARGE',
        PageCountLimitExceeded: 'INPUT_TOO_LARGE',
        ObjectCountLimitExceeded: 'INPUT_TOO_LARGE',
        NestingDepthExceeded: 'INVALID_PDF',
        CyclicReferenceDetected: 'INVALID_PDF',
        InvalidPdf: 'INVALID_PDF',
        InvalidPageSelection: 'INVALID_PAGE_SELECTION',
        InvalidInput: 'INVALID_PAGE_SELECTION',
        InvalidHandle: 'INVALID_HANDLE',
        UnsafeArchivePath: 'UNSAFE_ARCHIVE_PATH',
        ZipBombDetected: 'ZIP_BOMB',
        InvalidArchive: 'INVALID_ARCHIVE',
        XmlEntityBombDetected: 'XML_ENTITY_BOMB',
      };
      const mapped = codeMap[parsed.code] ?? 'EXECUTION_FAILED';
      let detailMsg: string;
      if (parsed.code === 'UnsafeArchivePath' && typeof parsed.detail?.path === 'string') {
        detailMsg = `Unsafe archive entry path rejected: "${parsed.detail.path}"`;
      } else if (parsed.code === 'ZipBombDetected' && typeof parsed.detail?.message === 'string') {
        detailMsg = `Archive rejected (possible zip bomb): ${parsed.detail.message}`;
      } else if (parsed.code === 'XmlEntityBombDetected' && typeof parsed.detail?.entry === 'string') {
        detailMsg = `XML entity expansion / XXE declaration rejected in archive entry "${parsed.detail.entry}"`;
      } else if (parsed.detail && typeof parsed.detail.message === 'string') {
        detailMsg = parsed.detail.message;
      } else {
        detailMsg = `${parsed.code}${parsed.detail ? `: ${JSON.stringify(parsed.detail)}` : ''}`;
      }
      return new EngineError(mapped, engineId, detailMsg, { recoverable: false, cause: err });
    }
  } catch {
    // Non-JSON error message; fall through cleanly
  }

  return new EngineError('EXECUTION_FAILED', engineId, raw, { recoverable: false, cause: err });
}
