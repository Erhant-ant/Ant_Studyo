import { PDFDict, PDFDocument, PDFName, PageSizes, degrees } from 'pdf-lib';
import type { PagePlanItem, PdfSecurityAuditReport } from '../../core/pdf/pdfTools';
import {
  EngineError,
  type EngineInfo,
  type EngineOperationOptions,
} from '../contracts/pdfContentEngine';
import type {
  PdfMergeOptions,
  PdfOperationResult,
  PdfOperationsEngine,
  PdfOptimizeOptions,
  PdfSecurityInspectionResult,
} from '../contracts/pdfOperationsEngine';

/**
 * TypeScript (`pdf-lib`) baseline & controlled-fallback implementation for PDF binary operations.
 */
export class TypeScriptPdfOperationsEngine implements PdfOperationsEngine {
  readonly id = 'typescript' as const;

  async initialize(): Promise<EngineInfo> {
    return this.getInfo();
  }

  getInfo(): EngineInfo {
    return {
      id: 'typescript',
      name: 'pdf-lib-typescript-operations',
      version: '1.17.1',
      capabilities: ['pdf-merge', 'pdf-extract-pages', 'pdf-rebuild-page-plan', 'pdf-resave'],
      initialized: true,
      initDurationMs: 0,
      usesWorker: false,
    };
  }

  async mergePdfs(
    sources: Uint8Array[],
    options?: PdfMergeOptions & EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
    }
    if (sources.length === 0) {
      throw new EngineError('INVALID_PAGE_SELECTION', 'typescript', 'At least one PDF is required to merge.');
    }

    const t0 = performance.now();
    const originalBytes = sources.reduce((sum, s) => sum + s.byteLength, 0);
    const merged = await PDFDocument.create();

    for (const bytes of sources) {
      if (options?.signal?.aborted) {
        throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
      }
      const src = await PDFDocument.load(bytes, { ignoreEncryption: false });
      const indices = src.getPageIndices();
      const copied = await merged.copyPages(src, indices);
      for (const page of copied) {
        merged.addPage(page);
      }
    }

    const outBytes = await merged.save({
      useObjectStreams: options?.useObjectStreams ?? false,
    });
    const durationMs = Number((performance.now() - t0).toFixed(3));

    return {
      bytes: outBytes,
      engineUsed: 'typescript',
      durationMs,
      transferOverheadMs: 0,
      pageCount: merged.getPageCount(),
      originalBytes,
      outputBytes: outBytes.byteLength,
      deduplicatedObjects: 0,
      compressedStreams: 0,
      removedOrphans: 0,
    };
  }

  async extractPages(
    sourceBytes: Uint8Array,
    oneBasedPages: number[],
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
    }
    if (oneBasedPages.length === 0) {
      throw new EngineError('INVALID_PAGE_SELECTION', 'typescript', 'No valid pages selected for extraction.');
    }

    const t0 = performance.now();
    const src = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
    const total = src.getPageCount();
    const validZeroBased = oneBasedPages.filter((p) => p >= 1 && p <= total).map((p) => p - 1);

    if (validZeroBased.length === 0) {
      throw new EngineError('INVALID_PAGE_SELECTION', 'typescript', 'Selected page numbers are out of range.');
    }

    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, validZeroBased);
    for (const page of copied) {
      out.addPage(page);
    }
    const outBytes = await out.save({ useObjectStreams: false });
    const durationMs = Number((performance.now() - t0).toFixed(3));

    return {
      bytes: outBytes,
      engineUsed: 'typescript',
      durationMs,
      transferOverheadMs: 0,
      pageCount: out.getPageCount(),
      originalBytes: sourceBytes.byteLength,
      outputBytes: outBytes.byteLength,
      deduplicatedObjects: 0,
      compressedStreams: 0,
      removedOrphans: 0,
    };
  }

  async rebuildPagePlan(
    sourceBytes: Uint8Array,
    plan: PagePlanItem[],
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
    }
    if (plan.length === 0) {
      throw new EngineError('INVALID_PAGE_SELECTION', 'typescript', 'Resulting PDF must contain at least one page.');
    }

    const t0 = performance.now();
    const src = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
    const total = src.getPageCount();
    const out = await PDFDocument.create();

    for (const item of plan) {
      if (item.sourcePage === null) {
        const size =
          item.blankSize === 'A5'
            ? PageSizes.A5
            : item.blankSize === 'Letter'
              ? PageSizes.Letter
              : PageSizes.A4;
        const blank = out.addPage(size);
        if (item.rotateDelta !== 0) {
          blank.setRotation(degrees(item.rotateDelta % 360));
        }
      } else if (item.sourcePage >= 1 && item.sourcePage <= total) {
        const [copied] = await out.copyPages(src, [item.sourcePage - 1]);
        if (item.rotateDelta !== 0) {
          const currentAngle = copied.getRotation().angle;
          copied.setRotation(degrees((currentAngle + item.rotateDelta) % 360));
        }
        out.addPage(copied);
      }
    }

    if (out.getPageCount() === 0) {
      throw new EngineError('INVALID_PAGE_SELECTION', 'typescript', 'Resulting PDF must contain at least one valid page.');
    }

    const outBytes = await out.save({ useObjectStreams: false });
    const durationMs = Number((performance.now() - t0).toFixed(3));

    return {
      bytes: outBytes,
      engineUsed: 'typescript',
      durationMs,
      transferOverheadMs: 0,
      pageCount: out.getPageCount(),
      originalBytes: sourceBytes.byteLength,
      outputBytes: outBytes.byteLength,
      deduplicatedObjects: 0,
      compressedStreams: 0,
      removedOrphans: 0,
    };
  }

  async optimizePdf(
    sourceBytes: Uint8Array,
    options?: PdfOptimizeOptions & EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
    }
    const t0 = performance.now();
    const src = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
    const outBytes = await src.save({
      useObjectStreams: options?.useObjectStreams ?? true,
    });
    const durationMs = Number((performance.now() - t0).toFixed(3));

    return {
      bytes: outBytes,
      engineUsed: 'typescript',
      durationMs,
      transferOverheadMs: 0,
      pageCount: src.getPageCount(),
      originalBytes: sourceBytes.byteLength,
      outputBytes: outBytes.byteLength,
      deduplicatedObjects: 0,
      compressedStreams: 0,
      removedOrphans: 0,
    };
  }

  async inspectSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<PdfSecurityInspectionResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
    }
    const t0 = performance.now();
    const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true, updateMetadata: false });
    const rawLatin = new TextDecoder('latin1').decode(sourceBytes);

    const javascriptEvidence: string[] = [];
    if (/\/JavaScript\b/.test(rawLatin)) javascriptEvidence.push('/JavaScript');
    if (/\/JS\s*[\(<]/.test(rawLatin)) javascriptEvidence.push('/JS action');
    if (/\/OpenAction\b/.test(rawLatin) && javascriptEvidence.length > 0) {
      javascriptEvidence.push('/OpenAction');
    }

    const attachmentMatches = rawLatin.match(/\/EmbeddedFile\b/g);
    const attachmentCount = attachmentMatches ? attachmentMatches.length : 0;

    const linkSet = new Set<string>();
    const uriRe = /\/URI\s*\(([^)]{1,500})\)/g;
    let um: RegExpExecArray | null;
    while ((um = uriRe.exec(rawLatin)) !== null) {
      linkSet.add(um[1].replace(/\\([()\\])/g, '$1'));
    }

    const metadataFields: Record<string, string> = {};
    const title = doc.getTitle();
    const author = doc.getAuthor();
    const subject = doc.getSubject();
    const rawKeywords = doc.getKeywords();
    const creator = doc.getCreator();
    const producer = doc.getProducer();
    if (title) metadataFields.Title = title;
    if (author) metadataFields.Author = author;
    if (subject) metadataFields.Subject = subject;
    if (rawKeywords) {
      const kws = rawKeywords
        .split(/[;,]/)
        .map((k) => k.trim())
        .filter(Boolean);
      if (kws.length > 0) metadataFields.Keywords = kws.join(', ');
    }
    if (creator) metadataFields.Creator = creator;
    if (producer) metadataFields.Producer = producer;

    const report: PdfSecurityAuditReport = {
      pageCount: doc.getPageCount(),
      isEncrypted: doc.isEncrypted,
      hasEmbeddedJavaScript: javascriptEvidence.length > 0,
      javascriptEvidence,
      attachmentCount,
      externalLinks: Array.from(linkSet),
      metadataFields,
    };

    return {
      report,
      engineUsed: 'typescript',
      durationMs: Number((performance.now() - t0).toFixed(3)),
      transferOverheadMs: 0,
    };
  }

  async sanitizeSecurity(
    sourceBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<PdfOperationResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
    }
    const t0 = performance.now();
    const doc = await PDFDocument.load(sourceBytes, { updateMetadata: false });
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');

    doc.context.trailerInfo.Info = undefined;
    const catalog = doc.catalog;
    catalog.delete(PDFName.of('Metadata'));
    catalog.delete(PDFName.of('OpenAction'));
    catalog.delete(PDFName.of('AA'));
    const names = catalog.get(PDFName.of('Names'));
    if (names instanceof PDFDict) {
      names.delete(PDFName.of('JavaScript'));
    }

    const outBytes = await doc.save();
    return {
      bytes: outBytes,
      engineUsed: 'typescript',
      durationMs: Number((performance.now() - t0).toFixed(3)),
      transferOverheadMs: 0,
      pageCount: doc.getPageCount(),
      originalBytes: sourceBytes.byteLength,
      outputBytes: outBytes.byteLength,
      deduplicatedObjects: 0,
      compressedStreams: 0,
      removedOrphans: 0,
    };
  }

  async dispose(): Promise<void> {
    // Stateless TypeScript engine; nothing to free.
  }
}
