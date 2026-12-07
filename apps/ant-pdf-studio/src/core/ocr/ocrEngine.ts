import { createWorker, type Block, type Worker } from 'tesseract.js';
import { PDFDocument, PageSizes, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { getBundledUnicodeFonts } from '../pdf/fontLoader';
import {
  extractTableFromPositionedItems,
  type PositionedTextItem,
} from '../text/smartTextCleaner';
import { normalizeUnicode } from '../text/turkishLocale';
import { preprocessCanvasForOcr, type PreprocessOptions } from './imagePreprocess';

export type OcrLanguageCode = 'tur' | 'eng' | 'tur+eng';

export interface OcrWordBox {
  text: string;
  confidence: number;
  lowConfidence: boolean;
  /** Pixel coordinates relative to OCR'd image width/height */
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

export interface OcrPageResult {
  pageNumber: number;
  imageWidth: number;
  imageHeight: number;
  fullText: string;
  correctedText: string;
  averageConfidence: number;
  lowConfidenceCount: number;
  words: OcrWordBox[];
  detectedTableRows: string[][];
  estimatedSkewDeg: number;
}

export interface OcrProgressUpdate {
  pageNumber: number;
  totalPages: number;
  stage: 'loading-engine' | 'preprocessing' | 'recognizing' | 'done';
  progress: number;
}

export const LOW_CONFIDENCE_THRESHOLD = 75;

function getOfflineOcrPaths(): { workerPath: string; corePath: string; langPath: string } {
  // Resolve relative to extension/app root — ZERO CDN URLs!
  if (typeof window !== 'undefined' && window.location) {
    const base = new URL('./ocr/', window.location.href).toString();
    return {
      workerPath: `${base}worker.min.js`,
      corePath: `${base}tesseract-core-lstm.wasm.js`,
      langPath: `${base}lang`,
    };
  }
  return {
    workerPath: './ocr/worker.min.js',
    corePath: './ocr/tesseract-core-lstm.wasm.js',
    langPath: './ocr/lang',
  };
}

function extractWordsFromBlocks(blocks: Block[] | null | undefined): OcrWordBox[] {
  const words: OcrWordBox[] = [];
  if (!blocks) return words;
  for (const block of blocks) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        for (const w of line.words ?? []) {
          const text = normalizeUnicode((w.text ?? '').trim());
          if (!text) continue;
          const conf = Number.isFinite(w.confidence) ? Math.round(w.confidence) : 0;
          words.push({
            text,
            confidence: conf,
            lowConfidence: conf < LOW_CONFIDENCE_THRESHOLD,
            bbox: {
              x0: w.bbox?.x0 ?? 0,
              y0: w.bbox?.y0 ?? 0,
              x1: w.bbox?.x1 ?? 0,
              y1: w.bbox?.y1 ?? 0,
            },
          });
        }
      }
    }
  }
  return words;
}

export interface OfflineOcrSession {
  recognizeCanvas: (
    canvas: HTMLCanvasElement,
    pageNumber: number,
    preprocess: PreprocessOptions,
  ) => Promise<OcrPageResult>;
  recognizeImageBuffer: (
    bytes: Uint8Array,
    pageNumber: number,
    width: number,
    height: number,
  ) => Promise<OcrPageResult>;
  terminate: () => Promise<void>;
}

/**
 * Creates a reusable 100% offline Tesseract.js v7 OCR worker session
 * backed by bundled local WASM core & MIT/Apache-2.0 Turkish + English traineddata.
 */
export async function createOfflineOcrSession(
  language: OcrLanguageCode,
  options: {
    onProgress?: (progress: number, status: string) => void;
    nodeLangDir?: string;
  } = {},
): Promise<OfflineOcrSession> {
  const isNode =
    typeof process !== 'undefined' &&
    Boolean(process.versions?.node) &&
    typeof window === 'undefined';

  let worker: Worker;

  if (isNode) {
    const pathSpec = 'node:' + 'path';
    const { resolve } = (await import(/* @vite-ignore */ pathSpec)) as typeof import('node:path');
    const langDir = options.nodeLangDir ?? resolve(process.cwd(), 'public', 'ocr', 'lang');
    worker = await createWorker(language, 1, {
      langPath: langDir,
      gzip: true,
      cacheMethod: 'none',
      logger: (m) => {
        if (typeof m.progress === 'number') {
          options.onProgress?.(m.progress, m.status || 'recognizing');
        }
      },
    });
  } else {
    const paths = getOfflineOcrPaths();
    worker = await createWorker(language, 1, {
      workerPath: paths.workerPath,
      corePath: paths.corePath,
      langPath: paths.langPath,
      workerBlobURL: false,
      gzip: true,
      cacheMethod: 'readOnly',
      logger: (m) => {
        if (typeof m.progress === 'number') {
          options.onProgress?.(m.progress, m.status || 'recognizing');
        }
      },
    });
  }

  const buildResult = (
    pageNumber: number,
    imageWidth: number,
    imageHeight: number,
    rawText: string,
    confidence: number,
    blocks: Block[] | null,
    estimatedSkewDeg: number,
  ): OcrPageResult => {
    const words = extractWordsFromBlocks(blocks);
    const lowConfidenceCount = words.filter((w) => w.lowConfidence).length;
    const normalized = normalizeUnicode((rawText ?? '').trim());

    const positioned: PositionedTextItem[] = words.map((w) => ({
      str: w.text,
      x: w.bbox.x0,
      y: w.bbox.y0,
      width: Math.max(1, w.bbox.x1 - w.bbox.x0),
      height: Math.max(6, w.bbox.y1 - w.bbox.y0),
    }));
    const tableCandidate = extractTableFromPositionedItems(positioned);
    // Only mark as table when at least 2 rows x 2 columns exist
    const detectedTableRows =
      tableCandidate.length >= 2 && (tableCandidate[0]?.length ?? 0) >= 2 ? tableCandidate : [];

    return {
      pageNumber,
      imageWidth,
      imageHeight,
      fullText: normalized,
      correctedText: normalized,
      averageConfidence: Math.round(confidence || 0),
      lowConfidenceCount,
      words,
      detectedTableRows,
      estimatedSkewDeg,
    };
  };

  return {
    async recognizeCanvas(canvas, pageNumber, preprocess) {
      const pre = preprocessCanvasForOcr(canvas, preprocess);
      // Pass PNG data URL so Web Worker serialization is 100% deterministic across Edge/Chrome
      const imageInput = pre.canvas.toDataURL('image/png');
      const res = await worker.recognize(imageInput, {}, { text: true, blocks: true });
      return buildResult(
        pageNumber,
        pre.canvas.width,
        pre.canvas.height,
        res.data.text,
        res.data.confidence,
        res.data.blocks,
        pre.estimatedSkewDeg,
      );
    },

    async recognizeImageBuffer(bytes, pageNumber, width, height) {
      const input =
        typeof Buffer !== 'undefined' ? Buffer.from(bytes) : new Blob([new Uint8Array(bytes)]);
      const res = await worker.recognize(input, {}, { text: true, blocks: true });
      return buildResult(
        pageNumber,
        width,
        height,
        res.data.text,
        res.data.confidence,
        res.data.blocks,
        0,
      );
    },

    async terminate() {
      await worker.terminate();
    },
  };
}

/**
 * Injects an invisible (opacity: 0), Unicode-exact (Turkish-compatible) searchable text layer
 * onto a non-destructive copy of the original PDF using verified OCR word coordinates
 * (or user-corrected text fallback when manually edited).
 */
export async function createSearchablePdfFromOcr(
  sourcePdfBytes: Uint8Array,
  ocrPages: OcrPageResult[],
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourcePdfBytes);
  doc.registerFontkit(fontkit);
  const { regular } = await getBundledUnicodeFonts();
  const font = await doc.embedFont(regular);

  const pages = doc.getPages();

  for (const ocr of ocrPages) {
    const page = pages[ocr.pageNumber - 1];
    if (!page) continue;
    const { width: pdfW, height: pdfH } = page.getSize();
    const scaleX = ocr.imageWidth > 0 ? pdfW / ocr.imageWidth : 1;
    const scaleY = ocr.imageHeight > 0 ? pdfH / ocr.imageHeight : 1;

    const userModified = ocr.correctedText.trim() !== ocr.fullText.trim();

    if (!userModified && ocr.words.length > 0) {
      for (const word of ocr.words) {
        const clean = word.text.replace(/[\r\n\t]+/g, ' ').trim();
        if (!clean) continue;
        const boxH = Math.max(6, (word.bbox.y1 - word.bbox.y0) * scaleY);
        const fontSize = Math.max(5, Math.min(48, boxH * 0.85));
        const x = Math.max(0, word.bbox.x0 * scaleX);
        // Convert top-down pixel Y1 (baseline) to bottom-up PDF Y
        const y = Math.max(0, pdfH - word.bbox.y1 * scaleY);
        try {
          page.drawText(`${clean} `, {
            x,
            y,
            size: fontSize,
            font,
            color: rgb(0, 0, 0),
            opacity: 0,
          });
        } catch {
          // Skip unencodable control glyph if any
        }
      }
    } else if (ocr.correctedText.trim()) {
      // Embed user-verified corrected OCR text as invisible line-by-line searchable layer
      const lines = ocr.correctedText.split(/\r?\n/);
      let y = pdfH - 36;
      for (const line of lines) {
        const clean = line.trim();
        if (clean && y > 16) {
          try {
            page.drawText(clean, {
              x: 24,
              y,
              size: 10,
              font,
              color: rgb(0, 0, 0),
              opacity: 0,
            });
          } catch {
            // Skip unencodable character
          }
        }
        y -= 14;
      }
    }
  }

  return doc.save();
}

/**
 * Converts a scanned PNG/JPG image + OCR result into a standalone Searchable PDF.
 */
export async function createSearchablePdfFromScannedImage(
  imageBytes: Uint8Array,
  mimeType: string,
  ocrResult: OcrPageResult,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const isPng = mimeType.toLowerCase().includes('png');
  const img = isPng ? await doc.embedPng(imageBytes) : await doc.embedJpg(imageBytes);
  const { width, height } = img.scale(1);
  const scale = Math.min(1, PageSizes.A4[0] / width, PageSizes.A4[1] / height);
  const pageW = Math.max(200, width * scale);
  const pageH = Math.max(200, height * scale);

  const page = doc.addPage([pageW, pageH]);
  page.drawImage(img, { x: 0, y: 0, width: pageW, height: pageH });
  const baseBytes = await doc.save();

  return createSearchablePdfFromOcr(baseBytes, [{ ...ocrResult, pageNumber: 1 }]);
}
