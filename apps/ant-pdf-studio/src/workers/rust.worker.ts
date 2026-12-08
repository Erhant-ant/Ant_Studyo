/// <reference lib="webworker" />
import initWasm, {
  analyzeStreamBytes,
  auditZipWasm,
  buildUdfWasm,
  clearPageStreams,
  clearSearchIndex,
  closeDocument,
  closeSearchIndex,
  createSearchIndex,
  disposeAllDocuments,
  engineInfoJson,
  exciseRegisteredStream,
  exciseStreamBytes,
  extractPagesWasm,
  extractZipEntriesWasm,
  inspectDocxWasm,
  inspectPdfSecurityWasm,
  memoryStatsJson,
  mergePdfsWasm,
  openDocument,
  optimizePdfWasm,
  parseUdfWasm,
  querySearchIndex,
  rebuildPagePlanWasm,
  registerPageStream,
  removeSearchDoc,
  sanitizePdfSecurityWasm,
  upsertSearchDocs,
  type InitOutput,
} from '../engines/wasm/pkg/ant_wasm';
import wasmUrl from '../engines/wasm/pkg/ant_wasm_bg.wasm?url';
import type { RustWorkerRequest, RustWorkerResponse } from './protocol';

let wasmInitPromise: Promise<InitOutput> | null = null;
let wasmExports: InitOutput | null = null;
let initDurationMs = 0;

async function ensureWasmReady(): Promise<InitOutput> {
  if (wasmExports) return wasmExports;
  if (!wasmInitPromise) {
    const t0 = performance.now();
    wasmInitPromise = initWasm({ module_or_path: wasmUrl }).then((exports) => {
      wasmExports = exports;
      initDurationMs = Number((performance.now() - t0).toFixed(2));
      return exports;
    });
  }
  return wasmInitPromise;
}

function getLinearMemoryBytes(): number {
  return wasmExports?.memory?.buffer?.byteLength ?? 0;
}

function toCopyOwnedBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength && bytes.buffer instanceof ArrayBuffer) {
    return bytes.buffer;
  }
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.onmessage = async (event: MessageEvent<RustWorkerRequest>) => {
  const req = event.data;
  if (!req || typeof req.id !== 'number') return;

  try {
    await ensureWasmReady();

    switch (req.type) {
      case 'INIT': {
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'INIT',
          infoJson: engineInfoJson(),
          initDurationMs,
          wasmLinearMemoryBytes: getLinearMemoryBytes(),
        };
        workerScope.postMessage(res);
        return;
      }

      case 'MEMORY_STATS': {
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'MEMORY_STATS',
          statsJson: memoryStatsJson(),
          wasmLinearMemoryBytes: getLinearMemoryBytes(),
        };
        workerScope.postMessage(res);
        return;
      }

      case 'OPEN_DOCUMENT': {
        const handle = openDocument();
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'OPEN_DOCUMENT',
          handle,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'REGISTER_PAGE_STREAM': {
        const bytes = new Uint8Array(req.streamBuffer);
        const streamIndex = registerPageStream(req.handle, req.pageNumber, bytes);
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'REGISTER_PAGE_STREAM',
          streamIndex,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'CLEAR_PAGE_STREAMS': {
        clearPageStreams(req.handle, req.pageNumber);
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'CLEAR_PAGE_STREAMS',
        } satisfies RustWorkerResponse);
        return;
      }

      case 'CLOSE_DOCUMENT': {
        const closed = closeDocument(req.handle);
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'CLOSE_DOCUMENT',
          closed,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'DISPOSE_ALL': {
        disposeAllDocuments();
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'DISPOSE_ALL',
        } satisfies RustWorkerResponse);
        return;
      }

      case 'ANALYZE_STREAM': {
        const t0 = performance.now();
        const bytes = new Uint8Array(req.streamBuffer);
        const analysisJson = analyzeStreamBytes(bytes);
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'ANALYZE_STREAM',
          analysisJson,
          workerDurationMs,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'EXCISE_STREAM': {
        const t0 = performance.now();
        const bytes = new Uint8Array(req.streamBuffer);
        const wasmOut = exciseStreamBytes(bytes, JSON.stringify(req.targets));
        let rewrittenBuf: ArrayBuffer;
        let metadataJson: string;
        try {
          metadataJson = wasmOut.metadataJson;
          rewrittenBuf = toCopyOwnedBuffer(wasmOut.takeBytes());
        } finally {
          wasmOut.free();
        }
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'EXCISE_STREAM',
          rewrittenBuffer: rewrittenBuf,
          metadataJson,
          workerDurationMs,
        };
        // Transfer ArrayBuffer ownership back without an extra main-thread copy
        workerScope.postMessage(res, [rewrittenBuf]);
        return;
      }

      case 'EXCISE_REGISTERED_STREAM': {
        const t0 = performance.now();
        const wasmOut = exciseRegisteredStream(
          req.handle,
          req.pageNumber,
          req.streamIndex,
          JSON.stringify(req.targets),
        );
        let rewrittenBuf: ArrayBuffer;
        let metadataJson: string;
        try {
          metadataJson = wasmOut.metadataJson;
          rewrittenBuf = toCopyOwnedBuffer(wasmOut.takeBytes());
        } finally {
          wasmOut.free();
        }
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'EXCISE_REGISTERED_STREAM',
          rewrittenBuffer: rewrittenBuf,
          metadataJson,
          workerDurationMs,
        };
        workerScope.postMessage(res, [rewrittenBuf]);
        return;
      }

      case 'MERGE_PDFS': {
        const t0 = performance.now();
        const packed = new Uint8Array(req.packedBuffer);
        const lengths = new Uint32Array(req.byteLengths);
        const wasmOut = mergePdfsWasm(packed, lengths, JSON.stringify(req.options ?? {}));
        let outputBuf: ArrayBuffer;
        let metadataJson: string;
        try {
          metadataJson = wasmOut.metadataJson;
          outputBuf = toCopyOwnedBuffer(wasmOut.takeBytes());
        } finally {
          wasmOut.free();
        }
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'MERGE_PDFS',
          outputBuffer: outputBuf,
          metadataJson,
          workerDurationMs,
        };
        workerScope.postMessage(res, [outputBuf]);
        return;
      }

      case 'EXTRACT_PAGES': {
        const t0 = performance.now();
        const source = new Uint8Array(req.sourceBuffer);
        const pages = new Uint32Array(req.oneBasedPages);
        const wasmOut = extractPagesWasm(source, pages);
        let outputBuf: ArrayBuffer;
        let metadataJson: string;
        try {
          metadataJson = wasmOut.metadataJson;
          outputBuf = toCopyOwnedBuffer(wasmOut.takeBytes());
        } finally {
          wasmOut.free();
        }
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'EXTRACT_PAGES',
          outputBuffer: outputBuf,
          metadataJson,
          workerDurationMs,
        };
        workerScope.postMessage(res, [outputBuf]);
        return;
      }

      case 'REBUILD_PAGE_PLAN': {
        const t0 = performance.now();
        const source = new Uint8Array(req.sourceBuffer);
        const wasmOut = rebuildPagePlanWasm(source, JSON.stringify(req.plan));
        let outputBuf: ArrayBuffer;
        let metadataJson: string;
        try {
          metadataJson = wasmOut.metadataJson;
          outputBuf = toCopyOwnedBuffer(wasmOut.takeBytes());
        } finally {
          wasmOut.free();
        }
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'REBUILD_PAGE_PLAN',
          outputBuffer: outputBuf,
          metadataJson,
          workerDurationMs,
        };
        workerScope.postMessage(res, [outputBuf]);
        return;
      }

      case 'OPTIMIZE_PDF': {
        const t0 = performance.now();
        const source = new Uint8Array(req.sourceBuffer);
        const wasmOut = optimizePdfWasm(source, JSON.stringify(req.options ?? {}));
        let outputBuf: ArrayBuffer;
        let metadataJson: string;
        try {
          metadataJson = wasmOut.metadataJson;
          outputBuf = toCopyOwnedBuffer(wasmOut.takeBytes());
        } finally {
          wasmOut.free();
        }
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'OPTIMIZE_PDF',
          outputBuffer: outputBuf,
          metadataJson,
          workerDurationMs,
        };
        workerScope.postMessage(res, [outputBuf]);
        return;
      }

      case 'INSPECT_PDF_SECURITY': {
        const t0 = performance.now();
        const source = new Uint8Array(req.sourceBuffer);
        const reportJson = inspectPdfSecurityWasm(source);
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'INSPECT_PDF_SECURITY',
          reportJson,
          workerDurationMs,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'SANITIZE_PDF_SECURITY': {
        const t0 = performance.now();
        const source = new Uint8Array(req.sourceBuffer);
        const wasmOut = sanitizePdfSecurityWasm(source);
        let outputBuf: ArrayBuffer;
        let metadataJson: string;
        try {
          metadataJson = wasmOut.metadataJson;
          outputBuf = toCopyOwnedBuffer(wasmOut.takeBytes());
        } finally {
          wasmOut.free();
        }
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'SANITIZE_PDF_SECURITY',
          outputBuffer: outputBuf,
          metadataJson,
          workerDurationMs,
        };
        workerScope.postMessage(res, [outputBuf]);
        return;
      }

      case 'CREATE_SEARCH_INDEX': {
        const handle = createSearchIndex();
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'CREATE_SEARCH_INDEX',
          handle,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'UPSERT_SEARCH_DOCS': {
        const t0 = performance.now();
        const statsJson = upsertSearchDocs(req.handle, JSON.stringify(req.docs));
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'UPSERT_SEARCH_DOCS',
          statsJson,
          workerDurationMs,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'REMOVE_SEARCH_DOC': {
        const removed = removeSearchDoc(req.handle, req.docId);
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'REMOVE_SEARCH_DOC',
          removed,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'CLEAR_SEARCH_INDEX': {
        clearSearchIndex(req.handle);
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'CLEAR_SEARCH_INDEX',
        } satisfies RustWorkerResponse);
        return;
      }

      case 'QUERY_SEARCH_INDEX': {
        const t0 = performance.now();
        const hitsJson = querySearchIndex(req.handle, JSON.stringify(req.queryOptions));
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'QUERY_SEARCH_INDEX',
          hitsJson,
          workerDurationMs,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'CLOSE_SEARCH_INDEX': {
        const closed = closeSearchIndex(req.handle);
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'CLOSE_SEARCH_INDEX',
          closed,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'AUDIT_ZIP': {
        const t0 = performance.now();
        const bytes = new Uint8Array(req.archiveBuffer);
        const auditJson = auditZipWasm(bytes, JSON.stringify(req.limits ?? {}));
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'AUDIT_ZIP',
          auditJson,
          workerDurationMs,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'EXTRACT_ZIP_ENTRIES': {
        const t0 = performance.now();
        const bytes = new Uint8Array(req.archiveBuffer);
        const wasmOut = extractZipEntriesWasm(
          bytes,
          JSON.stringify(req.filter ?? {}),
          JSON.stringify(req.limits ?? {}),
        );
        let packedBuf: ArrayBuffer;
        let metadataJson: string;
        try {
          metadataJson = wasmOut.metadataJson;
          packedBuf = toCopyOwnedBuffer(wasmOut.takeBytes());
        } finally {
          wasmOut.free();
        }
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'EXTRACT_ZIP_ENTRIES',
          packedBuffer: packedBuf,
          metadataJson,
          workerDurationMs,
        };
        workerScope.postMessage(res, [packedBuf]);
        return;
      }

      case 'PARSE_UDF': {
        const t0 = performance.now();
        const bytes = new Uint8Array(req.archiveBuffer);
        const parsedJson = parseUdfWasm(bytes, JSON.stringify(req.limits ?? {}));
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'PARSE_UDF',
          parsedJson,
          workerDurationMs,
        } satisfies RustWorkerResponse);
        return;
      }

      case 'BUILD_UDF': {
        const t0 = performance.now();
        const outBytes = buildUdfWasm(req.docJson, req.pageSetupJson);
        const outputBuf = toCopyOwnedBuffer(outBytes);
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        const res: RustWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'BUILD_UDF',
          outputBuffer: outputBuf,
          workerDurationMs,
        };
        workerScope.postMessage(res, [outputBuf]);
        return;
      }

      case 'INSPECT_DOCX': {
        const t0 = performance.now();
        const bytes = new Uint8Array(req.archiveBuffer);
        const reportJson = inspectDocxWasm(bytes, JSON.stringify(req.limits ?? {}));
        const workerDurationMs = Number((performance.now() - t0).toFixed(3));
        workerScope.postMessage({
          id: req.id,
          ok: true,
          type: 'INSPECT_DOCX',
          reportJson,
          workerDurationMs,
        } satisfies RustWorkerResponse);
        return;
      }
    }
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const res: RustWorkerResponse = {
      id: req.id,
      ok: false,
      errorCode: 'EXECUTION_FAILED',
      errorMessage: rawMsg,
    };
    workerScope.postMessage(res);
  }
};
