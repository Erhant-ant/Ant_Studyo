import type { ContentExciseTarget } from '../engines/contracts/pdfContentEngine';
import type { PdfMergeOptions, PdfOptimizeOptions } from '../engines/contracts/pdfOperationsEngine';
import type { PagePlanItem } from '../core/pdf/pdfTools';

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
      type: 'MERGE_PDFS' | 'EXTRACT_PAGES' | 'REBUILD_PAGE_PLAN' | 'OPTIMIZE_PDF';
      outputBuffer: ArrayBuffer;
      metadataJson: string;
      workerDurationMs: number;
    }
  | {
      id: number;
      ok: false;
      errorCode: string;
      errorMessage: string;
    };
