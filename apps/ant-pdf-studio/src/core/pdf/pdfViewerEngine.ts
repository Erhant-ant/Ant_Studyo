import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { findTextMatches } from '../text/turkishLocale';
import {
  assembleLinesFromTextItems,
  sortTextItemsReadingOrder,
  type PositionedTextItem,
} from '../text/smartTextCleaner';
import type { NormalizedRect } from '../storage/types';

let workerConfigured = false;

export function ensurePdfWorkerConfigured(): void {
  if (workerConfigured) return;
  if (typeof window !== 'undefined') {
    GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  }
  workerConfigured = true;
}

export interface OutlineNode {
  title: string;
  pageNumber: number | null;
  children: OutlineNode[];
}

export interface PdfSearchHit {
  pageNumber: number;
  matchIndex: number;
  snippet: string;
}

export interface PdfPageLink {
  url: string;
  rect: NormalizedRect;
}

export interface LoadedPdfDocument {
  proxy: PDFDocumentProxy;
  numPages: number;
  pageLabels: string[] | null;
  outline: OutlineNode[];
  info: Record<string, string>;
  firstPageText: string;
  /** Releases decoded inactive page/font caches cleanly when switching background tabs */
  releaseInactiveMemory: () => Promise<void>;
  dispose: () => Promise<void>;
}

/** Bounded LRU page-text cache per open PDF proxy (evicts oldest page beyond 120 pages, cleared on dispose) */
const PAGE_TEXT_LRU_LIMIT = 120;
const proxyTextCaches = new WeakMap<PDFDocumentProxy, Map<number, string>>();

function getProxyTextCache(proxy: PDFDocumentProxy): Map<number, string> {
  let cache = proxyTextCaches.get(proxy);
  if (!cache) {
    cache = new Map();
    proxyTextCaches.set(proxy, cache);
  }
  return cache;
}

function setCachedPageText(proxy: PDFDocumentProxy, pageNumber: number, text: string): void {
  const cache = getProxyTextCache(proxy);
  if (cache.has(pageNumber)) {
    cache.delete(pageNumber);
  } else if (cache.size >= PAGE_TEXT_LRU_LIMIT) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(pageNumber, text);
}

/**
 * Loads a PDF safely off the main thread in PDF.js worker.
 * Always clones the input byte slice so worker transfer never detaches caller ArrayBuffers.
 * Disables embedded PDF JavaScript and eval for security.
 */
export async function loadPdfFromBytes(bytes: Uint8Array): Promise<LoadedPdfDocument> {
  ensurePdfWorkerConfigured();
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);

  const loadingTask = getDocument({
    data: safeCopy,
    enableXfa: false,
    useSystemFonts: true,
    isOffscreenCanvasSupported: false,
  });

  const proxy = await loadingTask.promise;
  const numPages = proxy.numPages;

  const [pageLabels, rawOutline, metaResult, firstPageText] = await Promise.all([
    proxy.getPageLabels().catch(() => null),
    proxy.getOutline().catch(() => null),
    proxy.getMetadata().catch(() => null),
    extractPageReadableText(proxy, 1).catch(() => ''),
  ]);

  const outline = rawOutline ? await resolveOutlineNodes(proxy, rawOutline) : [];
  const info: Record<string, string> = {};
  if (metaResult?.info && typeof metaResult.info === 'object') {
    for (const [k, v] of Object.entries(metaResult.info as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        info[k] = v.trim();
      }
    }
  }

  return {
    proxy,
    numPages,
    pageLabels,
    outline,
    info,
    firstPageText,
    releaseInactiveMemory: async () => {
      try {
        await proxy.cleanup();
      } catch {
        // Ignore cleanup errors on already-disposed proxies
      }
    },
    dispose: async () => {
      proxyTextCaches.delete(proxy);
      try {
        await proxy.cleanup();
      } catch {
        // Ignore cleanup errors
      }
      try {
        await loadingTask.destroy();
      } catch {
        // Ignore destroy errors
      }
    },
  };
}

interface RawPdfOutlineItem {
  title: string;
  dest?: string | unknown[] | null;
  items?: RawPdfOutlineItem[];
}

async function resolveOutlineNodes(
  proxy: PDFDocumentProxy,
  items: RawPdfOutlineItem[],
): Promise<OutlineNode[]> {
  const result: OutlineNode[] = [];
  for (const item of items) {
    let pageNumber: number | null = null;
    try {
      let dest = item.dest;
      if (typeof dest === 'string') {
        dest = await proxy.getDestination(dest);
      }
      if (Array.isArray(dest) && dest[0]) {
        const idx = await proxy.getPageIndex(dest[0] as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
        pageNumber = idx + 1;
      }
    } catch {
      pageNumber = null;
    }

    const children = item.items?.length ? await resolveOutlineNodes(proxy, item.items) : [];
    result.push({
      title: item.title || 'Untitled',
      pageNumber,
      children,
    });
  }
  return result;
}

/**
 * Extracts positioned text items from a PDF page in visual top-down coordinates (0..width, 0..height).
 * Uses PDF.js viewport transform so non-zero CropBox/MediaBox origins and page rotations map accurately.
 */
export async function extractPositionedTextItems(
  page: PDFPageProxy,
): Promise<{ items: PositionedTextItem[]; width: number; height: number }> {
  const viewport = page.getViewport({ scale: 1 });
  const textContent = await page.getTextContent();
  const items: PositionedTextItem[] = [];

  for (const raw of textContent.items) {
    if (!('str' in raw) || typeof raw.str !== 'string') continue;
    if (!raw.str) continue;
    const tx = raw.transform;
    const fontHeight = Math.max(6, Math.hypot(tx[2], tx[3]) || raw.height || 10);
    const [vx, vy] = viewport.convertToViewportPoint(tx[4], tx[5]);
    const x = Math.max(0, vx);
    const y = Math.max(0, vy - fontHeight);
    items.push({
      str: raw.str,
      x,
      y,
      width: Math.max(1, raw.width || raw.str.length * fontHeight * 0.5),
      height: fontHeight,
    });
  }

  return { items, width: viewport.width, height: viewport.height };
}

/**
 * Extracts text items whose center falls inside a normalized 0..1 selection rectangle.
 */
export async function extractItemsInNormalizedRect(
  page: PDFPageProxy,
  rect: NormalizedRect,
): Promise<{ items: PositionedTextItem[]; assembledText: string }> {
  const { items, width, height } = await extractPositionedTextItems(page);
  const minX = rect.x * width;
  const maxX = (rect.x + rect.width) * width;
  const minY = rect.y * height;
  const maxY = (rect.y + rect.height) * height;

  const inside = items.filter((item) => {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    return cx >= minX && cx <= maxX && cy >= minY && cy <= maxY;
  });

  const ordered = sortTextItemsReadingOrder(inside, width);
  return {
    items: ordered,
    assembledText: assembleLinesFromTextItems(ordered),
  };
}

export async function extractPageReadableText(
  proxy: PDFDocumentProxy,
  pageNumber: number,
): Promise<string> {
  const cache = getProxyTextCache(proxy);
  const cached = cache.get(pageNumber);
  if (cached !== undefined) {
    // Refresh LRU recency
    cache.delete(pageNumber);
    cache.set(pageNumber, cached);
    return cached;
  }
  const page = await proxy.getPage(pageNumber);
  const { items, width } = await extractPositionedTextItems(page);
  const ordered = sortTextItemsReadingOrder(items, width);
  const text = assembleLinesFromTextItems(ordered);
  setCachedPageText(proxy, pageNumber, text);
  return text;
}

/**
 * Extracts external link annotations (normalized rects + URL) for safe click interception.
 */
export async function extractPageExternalLinks(page: PDFPageProxy): Promise<PdfPageLink[]> {
  const viewport = page.getViewport({ scale: 1 });
  const annotations = await page.getAnnotations({ intent: 'display' });
  const links: PdfPageLink[] = [];

  for (const ann of annotations) {
    if (ann.subtype !== 'Link') continue;
    const rawUrl = typeof ann.url === 'string' ? ann.url : typeof ann.unsafeUrl === 'string' ? ann.unsafeUrl : null;
    if (!rawUrl || !Array.isArray(ann.rect) || ann.rect.length !== 4) continue;
    const [x1, y1, x2, y2] = ann.rect as [number, number, number, number];
    const [vx1, vy1] = viewport.convertToViewportPoint(x1, y1);
    const [vx2, vy2] = viewport.convertToViewportPoint(x2, y2);
    const left = Math.min(vx1, vx2);
    const right = Math.max(vx1, vx2);
    const top = Math.min(vy1, vy2);
    const bottom = Math.max(vy1, vy2);
    links.push({
      url: rawUrl,
      rect: {
        x: Math.max(0, left / viewport.width),
        y: Math.max(0, top / viewport.height),
        width: Math.min(1, Math.max(0.005, (right - left) / viewport.width)),
        height: Math.min(1, Math.max(0.005, (bottom - top) / viewport.height)),
      },
    });
  }
  return links;
}

/**
 * Searches across all pages of an open PDF using Turkish-aware locale matching,
 * yielding cleanly between pages and supporting cancellation via AbortSignal.
 */
export async function searchPdfDocument(
  proxy: PDFDocumentProxy,
  query: string,
  options: {
    caseSensitive?: boolean;
    wholeWord?: boolean;
    turkishAware?: boolean;
    signal?: AbortSignal;
    onProgress?: (page: number, total: number) => void;
  } = {},
): Promise<PdfSearchHit[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const hits: PdfSearchHit[] = [];
  const total = proxy.numPages;

  for (let p = 1; p <= total; p++) {
    if (options.signal?.aborted) break;
    options.onProgress?.(p, total);

    const text = await extractPageReadableText(proxy, p);
    const matches = findTextMatches(text, trimmed, {
      caseSensitive: options.caseSensitive,
      wholeWord: options.wholeWord,
      turkishAware: options.turkishAware,
    });

    matches.forEach((m, idx) => {
      hits.push({
        pageNumber: p,
        matchIndex: idx,
        snippet: m.snippet,
      });
    });

    // Yield periodically on large PDFs so UI stays responsive
    if (p % 10 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  return hits;
}

/**
 * Renders a PDF page canvas and aligned selectable PDF.js v6 TextLayer with capped DPR.
 * IMPORTANT: Never pre-scale ctx with setTransform(dpr, ...) while also passing transform:[dpr,...]
 * to page.render(), as PDF.js applies `transform` itself — doubling DPR would clip high-DPI pages!
 */
export async function renderPdfPageToDom(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  textLayerDiv: HTMLDivElement | null,
  scale: number,
  rotation: number,
  onRegisterCancel?: (cancelFn: () => void) => void,
): Promise<{ width: number; height: number; cancel: () => void }> {
  const viewport = page.getViewport({ scale, rotation });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
  canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context.');
  }
  // Identity matrix + crisp white page backdrop; PDF.js applies `transform` exactly ONCE
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const renderTask = page.render({
    canvas,
    viewport,
    transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
  });

  let textLayer: TextLayer | null = null;
  let aborted = false;

  const cancelAll = () => {
    aborted = true;
    try {
      renderTask.cancel();
    } catch {
      // Ignore already finished task
    }
    try {
      textLayer?.cancel();
    } catch {
      // Ignore
    }
  };

  // Register cancellation hook IMMEDIATELY before awaiting renderTask.promise
  onRegisterCancel?.(cancelAll);

  await renderTask.promise;
  if (aborted) {
    return { width: viewport.width, height: viewport.height, cancel: cancelAll };
  }

  if (textLayerDiv) {
    textLayerDiv.replaceChildren();
    textLayerDiv.style.setProperty('--scale-factor', String(scale));
    textLayerDiv.style.setProperty('--total-scale-factor', String(scale));
    textLayerDiv.style.width = `${viewport.width}px`;
    textLayerDiv.style.height = `${viewport.height}px`;

    const textContent = await page.getTextContent();
    if (aborted) {
      return { width: viewport.width, height: viewport.height, cancel: cancelAll };
    }
    textLayer = new TextLayer({
      textContentSource: textContent,
      container: textLayerDiv,
      viewport,
    });
    await textLayer.render();
  }

  return {
    width: viewport.width,
    height: viewport.height,
    cancel: cancelAll,
  };
}
