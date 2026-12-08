import type { ContentExciseTarget } from '../engines/contracts/pdfContentEngine';
import type { PdfMergeOptions, PdfOptimizeOptions } from '../engines/contracts/pdfOperationsEngine';
import type { PagePlanItem } from '../core/pdf/pdfTools';
import type { LocalSearchQueryOptions } from '../core/search/localFolderIndexer';
import type { ArchiveAuditLimits, ArchiveExtractFilter } from '../engines/contracts/archiveEngine';

export interface WorkerSearchDocPayload {
  id: string;
  formatId: string;
  title: string;
  fileName: string;
  author: string;
  pages: Array<{ pageNumber: number; text: string }>;
}

export type RustWorkerRequest =
  | {
      id: number;
      type: 'INIT';
    }
  | {
      id: number;
      type: 'MEMORY_STATS';
    }
  | {
      id: number;
      type: 'OPEN_DOCUMENT';
    }
  | {
      id: number;
      type: 'REGISTER_PAGE_STREAM';
      handle: number;
      pageNumber: number;
      streamBuffer: ArrayBuffer;
    }
  | {
      id: number;
      type: 'CLEAR_PAGE_STREAMS';
      handle: number;
      pageNumber: number;
    }
  | {
      id: number;
      type: 'CLOSE_DOCUMENT';
      handle: number;
    }
  | {
      id: number;
      type: 'DISPOSE_ALL';
    }
  | {
      id: number;
      type: 'ANALYZE_STREAM';
      streamBuffer: ArrayBuffer;
    }
  | {
      id: number;
      type: 'EXCISE_STREAM';
      streamBuffer: ArrayBuffer;
      targets: ContentExciseTarget[];
    }
  | {
      id: number;
      type: 'EXCISE_REGISTERED_STREAM';
      handle: number;
      pageNumber: number;
      streamIndex: number;
      targets: ContentExciseTarget[];
    }
  | {
      id: number;
      type: 'MERGE_PDFS';
      packedBuffer: ArrayBuffer;
      byteLengths: number[];
      options?: PdfMergeOptions;
    }
  | {
      id: number;
      type: 'EXTRACT_PAGES';
      sourceBuffer: ArrayBuffer;
      oneBasedPages: number[];
    }
  | {
      id: number;
      type: 'REBUILD_PAGE_PLAN';
      sourceBuffer: ArrayBuffer;
      plan: PagePlanItem[];
    }
  | {
      id: number;
      type: 'OPTIMIZE_PDF';
      sourceBuffer: ArrayBuffer;
      options?: PdfOptimizeOptions;
    }
  | {
      id: number;
      type: 'INSPECT_PDF_SECURITY';
      sourceBuffer: ArrayBuffer;
    }
  | {
      id: number;
      type: 'SANITIZE_PDF_SECURITY';
      sourceBuffer: ArrayBuffer;
    }
  | {
      id: number;
      type: 'CREATE_SEARCH_INDEX';
    }
  | {
      id: number;
      type: 'UPSERT_SEARCH_DOCS';
      handle: number;
      docs: WorkerSearchDocPayload[];
    }
  | {
      id: number;
      type: 'REMOVE_SEARCH_DOC';
      handle: number;
      docId: string;
    }
  | {
      id: number;
      type: 'CLEAR_SEARCH_INDEX';
      handle: number;
    }
  | {
      id: number;
      type: 'QUERY_SEARCH_INDEX';
      handle: number;
      queryOptions: LocalSearchQueryOptions;
    }
  | {
      id: number;
      type: 'CLOSE_SEARCH_INDEX';
      handle: number;
    }
  | {
      id: number;
      type: 'AUDIT_ZIP';
      archiveBuffer: ArrayBuffer;
      limits?: ArchiveAuditLimits;
    }
  | {
      id: number;
      type: 'EXTRACT_ZIP_ENTRIES';
      archiveBuffer: ArrayBuffer;
      filter?: ArchiveExtractFilter;
      limits?: ArchiveAuditLimits;
    }
  | {
      id: number;
      type: 'PARSE_UDF';
      archiveBuffer: ArrayBuffer;
      limits?: ArchiveAuditLimits;
    }
  | {
      id: number;
      type: 'BUILD_UDF';
      docJson: string;
      pageSetupJson: string;
    }
  | {
      id: number;
      type: 'INSPECT_DOCX';
      archiveBuffer: ArrayBuffer;
      limits?: ArchiveAuditLimits;
    };

export type RustWorkerResponse =
  | {
      id: number;
      ok: true;
      type: 'INIT';
      infoJson: string;
      initDurationMs: number;
      wasmLinearMemoryBytes: number;
    }
  | {
      id: number;
      ok: true;
      type: 'MEMORY_STATS';
      statsJson: string;
      wasmLinearMemoryBytes: number;
    }
  | {
      id: number;
      ok: true;
      type: 'OPEN_DOCUMENT';
      handle: number;
    }
  | {
      id: number;
      ok: true;
      type: 'REGISTER_PAGE_STREAM';
      streamIndex: number;
    }
  | {
      id: number;
      ok: true;
      type: 'CLEAR_PAGE_STREAMS';
    }
  | {
      id: number;
      ok: true;
      type: 'CLOSE_DOCUMENT';
      closed: boolean;
    }
  | {
      id: number;
      ok: true;
      type: 'DISPOSE_ALL';
    }
  | {
      id: number;
      ok: true;
      type: 'ANALYZE_STREAM';
      analysisJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'EXCISE_STREAM' | 'EXCISE_REGISTERED_STREAM';
      rewrittenBuffer: ArrayBuffer;
      metadataJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'MERGE_PDFS' | 'EXTRACT_PAGES' | 'REBUILD_PAGE_PLAN' | 'OPTIMIZE_PDF' | 'SANITIZE_PDF_SECURITY';
      outputBuffer: ArrayBuffer;
      metadataJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'INSPECT_PDF_SECURITY';
      reportJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'CREATE_SEARCH_INDEX';
      handle: number;
    }
  | {
      id: number;
      ok: true;
      type: 'UPSERT_SEARCH_DOCS';
      statsJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'REMOVE_SEARCH_DOC';
      removed: boolean;
    }
  | {
      id: number;
      ok: true;
      type: 'CLEAR_SEARCH_INDEX';
    }
  | {
      id: number;
      ok: true;
      type: 'QUERY_SEARCH_INDEX';
      hitsJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'CLOSE_SEARCH_INDEX';
      closed: boolean;
    }
  | {
      id: number;
      ok: true;
      type: 'AUDIT_ZIP';
      auditJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'EXTRACT_ZIP_ENTRIES';
      packedBuffer: ArrayBuffer;
      metadataJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'PARSE_UDF';
      parsedJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'BUILD_UDF';
      outputBuffer: ArrayBuffer;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: true;
      type: 'INSPECT_DOCX';
      reportJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: false;
      errorCode: string;
      errorMessage: string;
    };
