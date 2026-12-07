import { PDFDocument, PageSizes } from 'pdf-lib';

export interface PageAuditFinding {
  pageNumber: number;
  isLikelyBlank: boolean;
  duplicateOfPage: number | null;
  textLength: number;
}

/**
 * Separates odd pages (1, 3, 5...) and even pages (2, 4, 6...) into two non-destructive PDFs.
 */
export async function splitOddAndEvenPages(
  sourceBytes: Uint8Array,
): Promise<{ oddPdf: Uint8Array | null; evenPdf: Uint8Array | null; oddCount: number; evenCount: number }> {
  const src = await PDFDocument.load(sourceBytes);
  const total = src.getPageCount();
  const oddIndices: number[] = [];
  const evenIndices: number[] = [];

  for (let i = 0; i < total; i++) {
    if ((i + 1) % 2 === 1) oddIndices.push(i);
    else evenIndices.push(i);
  }

  let oddPdf: Uint8Array | null = null;
  let evenPdf: Uint8Array | null = null;

  if (oddIndices.length > 0) {
    const outOdd = await PDFDocument.create();
    const copied = await outOdd.copyPages(src, oddIndices);
    copied.forEach((p) => outOdd.addPage(p));
    oddPdf = await outOdd.save();
  }

  if (evenIndices.length > 0) {
    const outEven = await PDFDocument.create();
    const copied = await outEven.copyPages(src, evenIndices);
    copied.forEach((p) => outEven.addPage(p));
    evenPdf = await outEven.save();
  }

  return { oddPdf, evenPdf, oddCount: oddIndices.length, evenCount: evenIndices.length };
}

/**
 * Places 2 document pages side-by-side onto each A4 Landscape sheet (2-Up N-Up layout).
 */
export async function createTwoUpPdf(sourceBytes: Uint8Array): Promise<Uint8Array> {
  const src = await PDFDocument.load(sourceBytes);
  const out = await PDFDocument.create();
  const total = src.getPageCount();
  const sheetW = PageSizes.A4[1]; // Landscape width 841.89
  const sheetH = PageSizes.A4[0]; // Landscape height 595.28
  const margin = 18;
  const slotW = (sheetW - margin * 3) / 2;
  const slotH = sheetH - margin * 2;

  const srcPages = src.getPages();

  for (let i = 0; i < total; i += 2) {
    const sheet = out.addPage([sheetW, sheetH]);
    const leftSrc = srcPages[i];
    if (leftSrc && leftSrc.node.Contents()) {
      const left = await out.embedPage(leftSrc);
      const scale = Math.min(slotW / left.width, slotH / left.height);
      const w = left.width * scale;
      const h = left.height * scale;
      sheet.drawPage(left, {
        x: margin + (slotW - w) / 2,
        y: margin + (slotH - h) / 2,
        width: w,
        height: h,
      });
    }
    const rightSrc = srcPages[i + 1];
    if (rightSrc && rightSrc.node.Contents()) {
      const right = await out.embedPage(rightSrc);
      const scale = Math.min(slotW / right.width, slotH / right.height);
      const w = right.width * scale;
      const h = right.height * scale;
      sheet.drawPage(right, {
        x: margin * 2 + slotW + (slotW - w) / 2,
        y: margin + (slotH - h) / 2,
        width: w,
        height: h,
      });
    }
  }

  return out.save();
}

/**
 * Splits two-page book scan spreads down the horizontal center into separate crisp Left & Right pages
 * by adjusting CropBox/MediaBox non-destructively.
 */
export async function splitBookSpreads(sourceBytes: Uint8Array): Promise<Uint8Array> {
  const src = await PDFDocument.load(sourceBytes);
  const out = await PDFDocument.create();
  const total = src.getPageCount();

  for (let i = 0; i < total; i++) {
    const [leftCopy] = await out.copyPages(src, [i]);
    const [rightCopy] = await out.copyPages(src, [i]);
    const { width, height } = leftCopy.getSize();
    const halfW = width / 2;

    leftCopy.setCropBox(0, 0, halfW, height);
    leftCopy.setMediaBox(0, 0, halfW, height);

    rightCopy.setCropBox(halfW, 0, halfW, height);
    rightCopy.setMediaBox(halfW, 0, halfW, height);

    out.addPage(leftCopy);
    out.addPage(rightCopy);
  }

  return out.save();
}

/**
 * Detects likely blank pages and exact text-duplicate pages from extracted page texts.
 */
export function detectBlankAndDuplicatePages(pageTexts: string[]): PageAuditFinding[] {
  const seenTextToPage = new Map<string, number>();
  return pageTexts.map((raw, idx) => {
    const pageNumber = idx + 1;
    const normalized = raw.replace(/\s+/g, ' ').trim();
    const isLikelyBlank = normalized.length < 3;
    let duplicateOfPage: number | null = null;

    if (!isLikelyBlank && normalized.length >= 16) {
      const prev = seenTextToPage.get(normalized);
      if (prev !== undefined) {
        duplicateOfPage = prev;
      } else {
        seenTextToPage.set(normalized, pageNumber);
      }
    }

    return {
      pageNumber,
      isLikelyBlank,
      duplicateOfPage,
      textLength: normalized.length,
    };
  });
}
