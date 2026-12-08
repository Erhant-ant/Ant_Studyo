import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFRef,
  decodePDFRawStream,
  degrees,
  rgb,
  type PDFFont,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { PDFPageProxy } from 'pdfjs-dist';
import { getBundledUnicodeFonts } from './fontLoader';
import type { NormalizedRect } from '../storage/types';
import {
  TASK_PRIORITY,
  type ContentExciseTarget,
  type EngineId,
} from '../../engines/contracts/pdfContentEngine';
import { pdfEngineRegistry } from '../../engines/engineRegistry';
import {
  exciseTextOperatorsFromStreamTs,
  type LegacyTargetExciseBox,
} from '../../engines/typescript/tsPdfContentEngine';

export { exciseTextOperatorsFromStreamTs as exciseTextOperatorsFromStream };

export interface EditablePdfTextBlock {
  id: string;
  pageNumber: number;
  originalText: string;
  text: string;
  /** Unrotated PDF user-space bottom-left origin coordinates (pt) */
  pdfX: number;
  pdfY: number;
  /** Original PDF coordinates retained when user drags an existing block so old stream text is excised cleanly */
  origPdfX?: number;
  origPdfY?: number;
  pdfWidth: number;
  pdfHeight: number;
  /** Visual normalized 0..1 top-left coordinates for interactive WYSIWYG overlay */
  normRect: NormalizedRect;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  colorHex: string;
  align: 'left' | 'center' | 'right';
  deleted?: boolean;
  modified?: boolean;
  isNew?: boolean;
}

export interface PdfTableOverlay {
  id: string;
  pageNumber: number;
  /** Normalized 0..1 top-left coordinates */
  normRect: NormalizedRect;
  rows: string[][];
  headerFillHex?: string;
  borderColorHex?: string;
  fontSize?: number;
}

export interface PdfImageOverlay {
  id: string;
  pageNumber: number;
  normRect: NormalizedRect;
  mimeType: 'image/png' | 'image/jpeg';
  bytes: Uint8Array;
  previewUrl?: string;
  rotationDeg?: number;
}

export interface PdfContentEditPayload {
  textBlocks: EditablePdfTextBlock[];
  tables?: PdfTableOverlay[];
  images?: PdfImageOverlay[];
  /**
   * When an existing text block resides inside an opaque Form XObject or raster scan
   * with no page-level BT..ET operators, allow an explicit transparent visual fallback cover.
   */
  allowVisualFallback?: boolean;
  /** Optional AbortSignal for cooperative edit cancellation */
  signal?: AbortSignal;
  /** Optional explicit engine override for parity testing and A/B benchmarking */
  forceEngine?: EngineId;
}

export interface PdfEditBlockOutcome {
  blockId: string;
  pageNumber: number;
  method: 'true-content-stream' | 'new-object' | 'xobject-or-scan-fallback';
  excisedOperators: number;
}

export interface PdfContentEditResult {
  bytes: Uint8Array;
  trueStreamEdits: number;
  fallbackEdits: number;
  newObjectsAdded: number;
  partialTjSplits: number;
  xobjectInvocationsCount: number;
  engineUsed: EngineId;
  fallbackReason?: string;
  outcomes: PdfEditBlockOutcome[];
  warnings: string[];
}

interface RawPositionedPdfRun {
  str: string;
  pdfX: number;
  pdfY: number;
  width: number;
  height: number;
  fontName: string;
  bold: boolean;
  italic: boolean;
}

/**
 * Extracts clickable, editable text blocks (respecting multi-column & table cell boundaries)
 * directly from a PDF.js page, preserving exact PDF user-space coordinates and normalized visual rects.
 */
export async function extractEditablePdfBlocks(
  page: PDFPageProxy,
  pageNumber: number,
): Promise<EditablePdfTextBlock[]> {
  const viewport = page.getViewport({ scale: 1 });
  const textContent = await page.getTextContent();
  const styles = (textContent.styles ?? {}) as Record<string, { fontFamily?: string }>;
  const runs: RawPositionedPdfRun[] = [];

  for (const item of textContent.items) {
    if (!('str' in item) || typeof item.str !== 'string' || !item.str.trim()) continue;
    const tx = item.transform;
    const fontHeight = Math.max(6, Math.hypot(tx[2], tx[3]) || item.height || 10);
    const fontName = String(('fontName' in item ? item.fontName : '') || '');
    const family = styles[fontName]?.fontFamily ?? '';
    const fontMeta = `${fontName} ${family}`;
    const bold = /bold|black|heavy|semibold|demi/i.test(fontMeta);
    const italic = /italic|oblique/i.test(fontMeta);

    runs.push({
      str: item.str,
      pdfX: tx[4],
      pdfY: tx[5],
      width: Math.max(2, item.width || item.str.length * fontHeight * 0.5),
      height: fontHeight,
      fontName,
      bold,
      italic,
    });
  }

  // Sort visually top-to-bottom (higher PDF Y first), then left-to-right (lower PDF X first)
  runs.sort((a, b) => {
    if (Math.abs(a.pdfY - b.pdfY) <= Math.min(a.height, b.height) * 0.45) {
      return a.pdfX - b.pdfX;
    }
    return b.pdfY - a.pdfY;
  });

  // Cluster adjacent runs on the same baseline into editable line / table-cell blocks
  // Large horizontal gaps (> 2.2 * fontHeight) split columns & table cells cleanly!
  const blocks: EditablePdfTextBlock[] = [];
  let seq = 0;

  let current: RawPositionedPdfRun[] = [];
  const flushCurrent = () => {
    if (current.length === 0) return;
    current.sort((a, b) => a.pdfX - b.pdfX);
    let joined = '';
    for (let i = 0; i < current.length; i++) {
      const r = current[i];
      if (i > 0) {
        const prev = current[i - 1];
        const gap = r.pdfX - (prev.pdfX + prev.width);
        if (gap > r.height * 0.16 && !joined.endsWith(' ') && !r.str.startsWith(' ')) {
          joined += ' ';
        }
      }
      joined += r.str;
    }
    const cleanText = joined.trim();
    if (!cleanText) {
      current = [];
      return;
    }

    const minX = Math.min(...current.map((r) => r.pdfX));
    const maxX = Math.max(...current.map((r) => r.pdfX + r.width));
    const baseY = current[0].pdfY;
    const maxH = Math.max(...current.map((r) => r.height));
    const pdfWidth = Math.max(12, maxX - minX);
    const pdfHeight = Math.max(8, maxH * 1.18);

    // Map exact corners to normalized visual 0..1 coords via viewport transform
    const [vx1, vy1] = viewport.convertToViewportPoint(minX, baseY + maxH * 0.92);
    const [vx2, vy2] = viewport.convertToViewportPoint(maxX, baseY - maxH * 0.22);
    const left = Math.min(vx1, vx2);
    const right = Math.max(vx1, vx2);
    const top = Math.min(vy1, vy2);
    const bottom = Math.max(vy1, vy2);

    blocks.push({
      id: `p${pageNumber}_blk_${seq++}`,
      pageNumber,
      originalText: cleanText,
      text: cleanText,
      pdfX: minX,
      pdfY: baseY,
      origPdfX: minX,
      origPdfY: baseY,
      pdfWidth,
      pdfHeight,
      normRect: {
        x: Math.max(0, left / viewport.width),
        y: Math.max(0, top / viewport.height),
        width: Math.min(1, Math.max(0.02, (right - left) / viewport.width)),
        height: Math.min(1, Math.max(0.012, (bottom - top) / viewport.height)),
      },
      fontSize: Number(maxH.toFixed(1)),
      bold: current.some((r) => r.bold),
      italic: current.some((r) => r.italic),
      colorHex: '#111827',
      align: 'left',
      deleted: false,
      modified: false,
      isNew: false,
    });
    current = [];
  };

  for (const run of runs) {
    if (current.length === 0) {
      current.push(run);
      continue;
    }
    const last = current[current.length - 1];
    const sameLine = Math.abs(run.pdfY - last.pdfY) <= Math.min(run.height, last.height) * 0.45;
    const horizGap = run.pdfX - (last.pdfX + last.width);
    const maxMergeGap = Math.max(14, Math.min(run.height, last.height) * 2.1);

    if (sameLine && horizGap >= -last.height * 0.6 && horizGap <= maxMergeGap) {
      current.push(run);
    } else {
      flushCurrent();
      current.push(run);
    }
  }
  flushCurrent();

  return blocks;
}

// Content-stream tokenization, graphics/text state tracking, and surgical operator excision
// are dispatched through `pdfEngineRegistry` (Rust/WASM primary in Web Worker, TypeScript controlled fallback).


function parseHexColorRgb(hex: string): [number, number, number] {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return [0.07, 0.09, 0.15];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function wrapLinesToWidth(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const cand = `${cur} ${words[i]}`;
      if (maxWidth > 24 && font.widthOfTextAtSize(cand, fontSize) <= maxWidth) {
        cur = cand;
      } else {
        lines.push(cur);
        cur = words[i];
      }
    }
    lines.push(cur);
  }
  return lines;
}

/**
 * Applies real non-destructive PDF edits:
 * 1. Surgically excises edited/deleted original PDF text objects (Tj/TJ/'/") from `/Contents` streams.
 * 2. Writes replacement/new Unicode Turkish text (Noto Sans TTF) at exact positions, sizes, styles & colors.
 * 3. Draws newly added editable PDF tables (borders, header tint, cells) and images (PNG/JPEG).
 * 4. Returns an honest report indicating how many edits modified real PDF content streams vs XObject/scan fallback.
 */
export async function applyPdfContentEdits(
  sourceBytes: Uint8Array,
  payload: PdfContentEditPayload,
): Promise<PdfContentEditResult> {
  const pdfDoc = await PDFDocument.load(sourceBytes, { updateMetadata: false });
  pdfDoc.registerFontkit(fontkit);

  // Lazy selective font embedding (Phase 8): only embed Noto Sans Regular/Bold when actually drawn!
  let cachedFonts: { regular: Uint8Array; bold: Uint8Array } | null = null;
  let embeddedReg: PDFFont | null = null;
  let embeddedBold: PDFFont | null = null;
  const getFont = async (isBold: boolean): Promise<PDFFont> => {
    if (isBold && embeddedBold) return embeddedBold;
    if (!isBold && embeddedReg) return embeddedReg;
    if (!cachedFonts) cachedFonts = await getBundledUnicodeFonts();
    if (isBold) {
      embeddedBold = await pdfDoc.embedFont(cachedFonts.bold);
      return embeddedBold;
    }
    embeddedReg = await pdfDoc.embedFont(cachedFonts.regular);
    return embeddedReg;
  };

  const pages = pdfDoc.getPages();
  const outcomes: PdfEditBlockOutcome[] = [];
  const warnings: string[] = [];
  let trueStreamEdits = 0;
  let fallbackEdits = 0;
  let newObjectsAdded = 0;
  let totalPartialTjSplits = 0;
  let totalXobjectInvocations = 0;
  let engineUsed: EngineId = payload.forceEngine ?? pdfEngineRegistry.getPreferredEngine();
  let fallbackReason: string | undefined;

  // Group text blocks by page (page-scoped dirty tracking — untouched pages are skipped completely!)
  const blocksByPage = new Map<number, EditablePdfTextBlock[]>();
  for (const blk of payload.textBlocks) {
    if (!blk.isNew && !blk.modified && !blk.deleted) continue;
    const list = blocksByPage.get(blk.pageNumber) ?? [];
    list.push(blk);
    blocksByPage.set(blk.pageNumber, list);
  }

  for (const [pageNumber, pageBlocks] of blocksByPage.entries()) {
    const page = pages[pageNumber - 1];
    if (!page) continue;

    // 1. Real Content-Stream Excision via Hybrid Rust/WASM Engine (with controlled TS fallback)
    const existingTargets: LegacyTargetExciseBox[] = pageBlocks
      .filter((b) => !b.isNew)
      .map((b) => {
        const exX = b.origPdfX ?? b.pdfX;
        const exY = b.origPdfY ?? b.pdfY;
        return {
          blockId: b.id,
          minX: exX - Math.max(5, b.fontSize * 0.55),
          maxX: exX + b.pdfWidth + Math.max(6, b.fontSize * 0.65),
          minY: exY - Math.max(2.5, b.fontSize * 0.42),
          maxY: exY + Math.max(3.5, b.fontSize * 0.48),
          excisedCount: 0,
        };
      });

    let pageXobjects = 0;

    if (existingTargets.length > 0) {
      const contentsObj = page.node.Contents();
      const rawRefs: Array<{ ref: PDFRef; stream: PDFRawStream }> = [];

      if (contentsObj instanceof PDFRawStream) {
        const directRef = page.node.get(PDFName.of('Contents'));
        if (directRef instanceof PDFRef) {
          rawRefs.push({ ref: directRef, stream: contentsObj });
        }
      } else if (contentsObj instanceof PDFArray) {
        for (let i = 0; i < contentsObj.size(); i++) {
          const item = contentsObj.get(i);
          if (item instanceof PDFRef) {
            const looked = pdfDoc.context.lookup(item);
            if (looked instanceof PDFRawStream) {
              rawRefs.push({ ref: item, stream: looked });
            }
          }
        }
      }

      const engineTargets: ContentExciseTarget[] = existingTargets.map((t) => ({
        blockId: t.blockId,
        minX: t.minX,
        maxX: t.maxX,
        minY: t.minY,
        maxY: t.maxY,
      }));

      for (const { ref, stream } of rawRefs) {
        try {
          const decodedBytes = decodePDFRawStream(stream).decode();
          const exciseRes = await pdfEngineRegistry.exciseStream(decodedBytes, engineTargets, {
            priority: TASK_PRIORITY.USER_SAVE,
            signal: payload.signal,
            forceEngine: payload.forceEngine,
          });
          engineUsed = exciseRes.engineUsed;
          if (exciseRes.fallbackReason) {
            fallbackReason = exciseRes.fallbackReason;
          }
          totalPartialTjSplits += exciseRes.partialTjSplits;
          pageXobjects += exciseRes.xobjectInvocations.length;
          totalXobjectInvocations += exciseRes.xobjectInvocations.length;

          for (let i = 0; i < exciseRes.targetOutcomes.length; i++) {
            const o = exciseRes.targetOutcomes[i];
            if (o && existingTargets[i]) {
              existingTargets[i].excisedCount += o.excisedCount;
            }
          }

          if (exciseRes.totalExcised > 0) {
            const newStream = pdfDoc.context.flateStream(exciseRes.rewrittenBytes);
            pdfDoc.context.assign(ref, newStream);
          }
        } catch (err) {
          // Re-throw explicit cancellation; otherwise handle un-decodable filter transparently below
          if (err instanceof Error && (err.name === 'AbortError' || err.message.includes('cancel'))) {
            throw err;
          }
        }
      }
    }

    // 2. Render updated/new text blocks & record honest audit outcomes
    for (const blk of pageBlocks) {
      const target = existingTargets.find((t) => t.blockId === blk.id);
      if (blk.isNew) {
        newObjectsAdded++;
        outcomes.push({ blockId: blk.id, pageNumber, method: 'new-object', excisedOperators: 0 });
      } else if (target && target.excisedCount > 0) {
        trueStreamEdits++;
        outcomes.push({
          blockId: blk.id,
          pageNumber,
          method: 'true-content-stream',
          excisedOperators: target.excisedCount,
        });
      } else {
        fallbackEdits++;
        outcomes.push({
          blockId: blk.id,
          pageNumber,
          method: 'xobject-or-scan-fallback',
          excisedOperators: 0,
        });
        warnings.push(
          `Page ${pageNumber} ("${blk.originalText.slice(0, 32)}"): text was inside an opaque Form XObject (${pageXobjects} Do invocation(s)) or raster scan rather than direct page BT..ET stream.`,
        );
        if (payload.allowVisualFallback !== false) {
          const maskX = blk.origPdfX ?? blk.pdfX;
          const maskY = blk.origPdfY ?? blk.pdfY;
          page.drawRectangle({
            x: maskX - 2,
            y: maskY - blk.fontSize * 0.28,
            width: blk.pdfWidth + 6,
            height: blk.pdfHeight + 3,
            color: rgb(1, 1, 1),
          });
        }
      }

      if (blk.deleted || !blk.text.trim()) continue;

      const font = await getFont(blk.bold);
      const [r, g, b] = parseHexColorRgb(blk.colorHex);
      const fontSize = Math.max(6, Math.min(72, blk.fontSize || 11));
      const { width: pageW, height: pageH } = page.getSize();

      const drawX = blk.isNew ? blk.normRect.x * pageW : blk.pdfX;
      const drawY = blk.isNew
        ? Math.max(12, pageH - blk.normRect.y * pageH - fontSize)
        : blk.pdfY;
      const maxWidth = Math.max(
        60,
        blk.isNew ? Math.max(blk.normRect.width * pageW, pageW - drawX - 24) : Math.max(blk.pdfWidth, pageW - drawX - 28),
      );

      const lines = wrapLinesToWidth(blk.text, font, fontSize, maxWidth);
      const lineStep = fontSize * 1.28;

      lines.forEach((line, idx) => {
        if (!line) return;
        const lineW = font.widthOfTextAtSize(line, fontSize);
        let xPos = drawX;
        if (blk.align === 'center') xPos = drawX + Math.max(0, (maxWidth - lineW) / 2);
        else if (blk.align === 'right') xPos = drawX + Math.max(0, maxWidth - lineW);

        page.drawText(line, {
          x: Math.max(8, xPos),
          y: Math.max(8, drawY - idx * lineStep),
          size: fontSize,
          font,
          color: rgb(r, g, b),
        });
      });
    }
  }

  // 3. Draw newly inserted Editable PDF Tables
  for (const tbl of payload.tables ?? []) {
    const page = pages[tbl.pageNumber - 1];
    if (!page || tbl.rows.length === 0) continue;
    const tblFontReg = await getFont(false);
    const tblFontBold = await getFont(true);
    const { width: pageW, height: pageH } = page.getSize();
    const tableX = tbl.normRect.x * pageW;
    const tableW = Math.max(120, tbl.normRect.width * pageW);
    const numCols = Math.max(1, ...tbl.rows.map((r) => r.length));
    const colW = tableW / numCols;
    const fontSize = tbl.fontSize ?? 9.5;
    const rowH = Math.max(20, fontSize * 2.15);
    const topY = pageH - tbl.normRect.y * pageH;
    const [hr, hg, hb] = parseHexColorRgb(tbl.headerFillHex || '#e2e8f0');
    const [br, bg, bb] = parseHexColorRgb(tbl.borderColorHex || '#64748b');

    tbl.rows.forEach((row, rIdx) => {
      const yBottom = Math.max(12, topY - (rIdx + 1) * rowH);
      for (let cIdx = 0; cIdx < numCols; cIdx++) {
        const cellX = tableX + cIdx * colW;
        page.drawRectangle({
          x: cellX,
          y: yBottom,
          width: colW,
          height: rowH,
          color: rIdx === 0 ? rgb(hr, hg, hb) : rgb(1, 1, 1),
          borderColor: rgb(br, bg, bb),
          borderWidth: 0.75,
        });
        const cellText = String(row[cIdx] ?? '').trim();
        if (cellText) {
          const cellFont = rIdx === 0 ? tblFontBold : tblFontReg;
          let fitted = cellText;
          const avail = Math.max(16, colW - 8);
          while (fitted.length > 1 && cellFont.widthOfTextAtSize(fitted, fontSize) > avail) {
            fitted = fitted.slice(0, -1);
          }
          page.drawText(fitted, {
            x: cellX + 4,
            y: yBottom + (rowH - fontSize) / 2 + 1,
            size: fontSize,
            font: cellFont,
            color: rgb(0.08, 0.12, 0.2),
          });
        }
      }
    });
    newObjectsAdded++;
  }

  // 4. Draw newly inserted PDF Images (PNG / JPEG)
  for (const img of payload.images ?? []) {
    const page = pages[img.pageNumber - 1];
    if (!page) continue;
    const { width: pageW, height: pageH } = page.getSize();
    const embedded =
      img.mimeType === 'image/jpeg'
        ? await pdfDoc.embedJpg(img.bytes)
        : await pdfDoc.embedPng(img.bytes);
    const drawW = Math.max(24, img.normRect.width * pageW);
    const drawH = Math.max(24, img.normRect.height * pageH);
    const x = img.normRect.x * pageW;
    const y = Math.max(8, pageH - img.normRect.y * pageH - drawH);

    page.drawImage(embedded, {
      x,
      y,
      width: drawW,
      height: drawH,
      rotate: img.rotationDeg ? degrees(img.rotationDeg) : undefined,
    });
    newObjectsAdded++;
  }

  const outBytes = await pdfDoc.save();
  return {
    bytes: outBytes,
    trueStreamEdits,
    fallbackEdits,
    newObjectsAdded,
    partialTjSplits: totalPartialTjSplits,
    xobjectInvocationsCount: totalXobjectInvocations,
    engineUsed,
    fallbackReason,
    outcomes,
    warnings,
  };
}
