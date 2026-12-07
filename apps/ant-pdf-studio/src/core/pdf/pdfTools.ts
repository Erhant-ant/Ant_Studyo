import {
  PDFDict,
  PDFDocument,
  PDFName,
  degrees,
  rgb,
  PageSizes,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { getBundledUnicodeFonts } from './fontLoader';

export interface PdfMetadataFields {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string[];
  creator?: string;
  producer?: string;
}

export interface PdfSecurityAuditReport {
  pageCount: number;
  isEncrypted: boolean;
  hasEmbeddedJavaScript: boolean;
  javascriptEvidence: string[];
  attachmentCount: number;
  externalLinks: string[];
  metadataFields: Record<string, string>;
}

/**
 * Parses human-readable 1-based page ranges like "1-3, 5, 7-9" into unique ordered 1-based page numbers.
 */
export function parsePageRange(expr: string, totalPages: number): number[] {
  if (totalPages < 1) return [];
  const cleaned = expr.trim();
  if (!cleaned) return [];

  const result: number[] = [];
  const seen = new Set<number>();

  for (const part of cleaned.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Number(rangeMatch[1]));
      const end = Math.min(totalPages, Number(rangeMatch[2]));
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        if (!seen.has(p)) {
          seen.add(p);
          result.push(p);
        }
      }
    } else if (/^\d+$/.test(token)) {
      const p = Number(token);
      if (p >= 1 && p <= totalPages && !seen.has(p)) {
        seen.add(p);
        result.push(p);
      }
    } else {
      throw new Error(`Invalid page range token: "${token}"`);
    }
  }
  return result;
}

/**
 * Non-destructively merges multiple PDFs into a new verified PDF binary.
 */
export async function mergePdfs(sources: Uint8Array[]): Promise<Uint8Array> {
  if (sources.length === 0) {
    throw new Error('At least one PDF is required to merge.');
  }
  const merged = await PDFDocument.create();
  for (const bytes of sources) {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const indices = src.getPageIndices();
    const copied = await merged.copyPages(src, indices);
    for (const page of copied) {
      merged.addPage(page);
    }
  }
  return merged.save();
}

/**
 * Non-destructively extracts the specified 1-based page numbers into a new PDF.
 */
export async function extractPdfPages(sourceBytes: Uint8Array, oneBasedPages: number[]): Promise<Uint8Array> {
  if (oneBasedPages.length === 0) {
    throw new Error('No valid pages selected for extraction.');
  }
  const src = await PDFDocument.load(sourceBytes);
  const total = src.getPageCount();
  const validZeroBased = oneBasedPages
    .filter((p) => p >= 1 && p <= total)
    .map((p) => p - 1);

  if (validZeroBased.length === 0) {
    throw new Error('Selected page numbers are out of range.');
  }

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, validZeroBased);
  for (const page of copied) {
    out.addPage(page);
  }
  return out.save();
}

export interface PagePlanItem {
  /** 1-based page number from original PDF, or null to insert a blank page */
  sourcePage: number | null;
  rotateDelta: 0 | 90 | 180 | 270;
  blankSize?: 'A4' | 'A5' | 'Letter';
}

/**
 * Builds a brand-new PDF following an explicit ordered page plan
 * (supports reorder, delete, rotate, duplicate, and blank page insertion).
 */
export async function rebuildPdfFromPagePlan(
  sourceBytes: Uint8Array,
  plan: PagePlanItem[],
): Promise<Uint8Array> {
  if (plan.length === 0) {
    throw new Error('Resulting PDF must contain at least one page.');
  }
  const src = await PDFDocument.load(sourceBytes);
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
      out.addPage(size);
    } else if (item.sourcePage >= 1 && item.sourcePage <= total) {
      const [copied] = await out.copyPages(src, [item.sourcePage - 1]);
      if (item.rotateDelta !== 0) {
        const currentAngle = copied.getRotation().angle;
        copied.setRotation(degrees((currentAngle + item.rotateDelta) % 360));
      }
      out.addPage(copied);
    }
  }
  return out.save();
}

/**
 * Adds a diagonal Unicode-safe (Turkish-compatible) text watermark onto every page of a new PDF copy.
 */
export async function addTextWatermarkToPdf(
  sourceBytes: Uint8Array,
  options: { text: string; opacity?: number; fontSize?: number },
): Promise<Uint8Array> {
  const watermarkText = options.text.trim();
  if (!watermarkText) {
    throw new Error('Watermark text cannot be empty.');
  }
  const doc = await PDFDocument.load(sourceBytes);
  doc.registerFontkit(fontkit);
  const { bold } = await getBundledUnicodeFonts();
  const font = await doc.embedFont(bold);

  const opacity = Math.max(0.05, Math.min(0.85, options.opacity ?? 0.22));
  const fontSize = Math.max(12, Math.min(96, options.fontSize ?? 42));

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(watermarkText, fontSize);
    page.drawText(watermarkText, {
      x: Math.max(24, (width - textWidth * 0.7) / 2),
      y: height / 2 - fontSize / 2,
      size: fontSize,
      font,
      color: rgb(0.42, 0.45, 0.52),
      opacity,
      rotate: degrees(35),
    });
  }
  return doc.save();
}

/**
 * Adds Unicode-safe headers, footers, and/or page numbering onto a new PDF copy.
 */
export async function addHeaderFooterToPdf(
  sourceBytes: Uint8Array,
  options: {
    headerText?: string;
    footerText?: string;
    includePageNumbers?: boolean;
    locale?: 'tr-TR' | 'en-US';
  },
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes);
  doc.registerFontkit(fontkit);
  const { regular } = await getBundledUnicodeFonts();
  const font = await doc.embedFont(regular);

  const pages = doc.getPages();
  const total = pages.length;
  const pageWord = options.locale === 'en-US' ? 'Page' : 'Sayfa';

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    const size = 9.5;
    if (options.headerText?.trim()) {
      const txt = options.headerText.trim();
      page.drawText(txt, {
        x: 36,
        y: height - 24,
        size,
        font,
        color: rgb(0.32, 0.36, 0.42),
      });
    }
    if (options.footerText?.trim()) {
      const txt = options.footerText.trim();
      page.drawText(txt, {
        x: 36,
        y: 18,
        size,
        font,
        color: rgb(0.32, 0.36, 0.42),
      });
    }
    if (options.includePageNumbers) {
      const label = `${pageWord} ${idx + 1} / ${total}`;
      const labelWidth = font.widthOfTextAtSize(label, size);
      page.drawText(label, {
        x: width - labelWidth - 36,
        y: 18,
        size,
        font,
        color: rgb(0.32, 0.36, 0.42),
      });
    }
  });

  return doc.save();
}

/**
 * Converts PNG and/or JPEG image buffers into a clean multi-page PDF.
 */
export async function convertImagesToPdf(
  images: Array<{ bytes: Uint8Array; mimeType: string; name?: string }>,
): Promise<Uint8Array> {
  if (images.length === 0) {
    throw new Error('At least one PNG or JPEG image is required.');
  }
  const doc = await PDFDocument.create();
  for (const img of images) {
    const lowerMime = img.mimeType.toLowerCase();
    const embedded =
      lowerMime.includes('png')
        ? await doc.embedPng(img.bytes)
        : lowerMime.includes('jpeg') || lowerMime.includes('jpg')
          ? await doc.embedJpg(img.bytes)
          : null;

    if (!embedded) {
      throw new Error(`Unsupported image format for direct PDF embedding: ${img.mimeType}`);
    }

    const { width, height } = embedded.scale(1);
    const maxW = PageSizes.A4[0] - 48;
    const maxH = PageSizes.A4[1] - 48;
    const scale = Math.min(1, maxW / width, maxH / height);
    const drawW = width * scale;
    const drawH = height * scale;
    const page = doc.addPage(PageSizes.A4);
    page.drawImage(embedded, {
      x: (PageSizes.A4[0] - drawW) / 2,
      y: (PageSizes.A4[1] - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }
  return doc.save();
}

/**
 * Reads standard PDF Info metadata without mutating the file.
 */
export async function readPdfMetadata(sourceBytes: Uint8Array): Promise<PdfMetadataFields> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true, updateMetadata: false });
  const rawKeywords = doc.getKeywords();
  return {
    title: doc.getTitle() || undefined,
    author: doc.getAuthor() || undefined,
    subject: doc.getSubject() || undefined,
    keywords: rawKeywords ? rawKeywords.split(/[;,]/).map((k) => k.trim()).filter(Boolean) : [],
    creator: doc.getCreator() || undefined,
    producer: doc.getProducer() || undefined,
  };
}

/**
 * Writes updated metadata fields onto a new PDF copy.
 */
export async function updatePdfMetadata(
  sourceBytes: Uint8Array,
  meta: PdfMetadataFields,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes);
  doc.setTitle(meta.title ?? '');
  doc.setAuthor(meta.author ?? '');
  doc.setSubject(meta.subject ?? '');
  doc.setKeywords(meta.keywords ?? []);
  doc.setCreator(meta.creator ?? '');
  doc.setProducer(meta.producer ?? '');
  return doc.save();
}

/**
 * Strips all identifying metadata fields (and removes catalog /JavaScript or /OpenAction entries if present)
 * to produce a privacy-sanitized PDF copy.
 */
export async function sanitizePdfMetadataAndActions(sourceBytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { updateMetadata: false });
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('');

  // Remove trailer Info dictionary & catalog XMP Metadata stream so no producer/creator leaks remain
  doc.context.trailerInfo.Info = undefined;
  const catalog = doc.catalog;
  catalog.delete(PDFName.of('Metadata'));
  catalog.delete(PDFName.of('OpenAction'));
  catalog.delete(PDFName.of('AA'));
  const names = catalog.get(PDFName.of('Names'));
  if (names instanceof PDFDict) {
    names.delete(PDFName.of('JavaScript'));
  }

  return doc.save();
}

/**
 * Audits raw PDF bytes & structure for security/privacy indicators:
 * - Embedded JavaScript actions (/JS, /JavaScript)
 * - Embedded file attachments (/EmbeddedFiles)
 * - External URI annotations (/URI)
 * - Identifying metadata fields
 * - Encryption dictionary
 */
export async function inspectPdfSecurity(sourceBytes: Uint8Array): Promise<PdfSecurityAuditReport> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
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

  const meta = await readPdfMetadata(sourceBytes);
  const metadataFields: Record<string, string> = {};
  if (meta.title) metadataFields.Title = meta.title;
  if (meta.author) metadataFields.Author = meta.author;
  if (meta.subject) metadataFields.Subject = meta.subject;
  if (meta.keywords?.length) metadataFields.Keywords = meta.keywords.join(', ');
  if (meta.creator) metadataFields.Creator = meta.creator;
  if (meta.producer) metadataFields.Producer = meta.producer;

  return {
    pageCount: doc.getPageCount(),
    isEncrypted: doc.isEncrypted,
    hasEmbeddedJavaScript: javascriptEvidence.length > 0,
    javascriptEvidence,
    attachmentCount,
    externalLinks: Array.from(linkSet),
    metadataFields,
  };
}

/**
 * Generates a realistic synthetic bilingual (Turkish + English) 3-page academic PDF
 * for zero-friction onboarding, manual exploration, and automated E2E testing.
 * Contains: Turkish characters (İstanbul, Işık, ğüşiöçĞÜŞİÖÇ), DOI, ISBN,
 * hyphenated lines, two-column research abstract, and a structured data table.
 */
export async function generateSampleAcademicPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const { regular, bold } = await getBundledUnicodeFonts();
  const fontReg = await doc.embedFont(regular);
  const fontBold = await doc.embedFont(bold);

  doc.setTitle('Çevrim Dışı Belge Platformları ve Akademik Araştırma Verimliliği');
  doc.setAuthor('Ayşe Yılmaz; Mehmet Kaya');
  doc.setSubject('Akademik Bilgi Yönetimi, PDF İşleme ve Çift Yönlü Atıf Sistemleri');
  doc.setKeywords(['PDF', 'Akademik Araştırma', 'Çevrim Dışı', 'Türkçe', 'DOCX']);
  doc.setCreator('Ant PDF Studio Synthetic Generator');
  doc.setProducer('Ant PDF Studio');

  // --- Page 1: Title, Metadata, DOI, Two-Column Abstract ---
  const p1 = doc.addPage(PageSizes.A4);
  const { width, height } = p1.getSize();

  p1.drawText('AKADEMİK ARAŞTIRMA MAKALESİ · 2026', {
    x: 48,
    y: height - 54,
    size: 9,
    font: fontBold,
    color: rgb(0.15, 0.35, 0.65),
  });
  p1.drawText('Çevrim Dışı Belge Platformları ve Akademik', {
    x: 48,
    y: height - 84,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.12, 0.2),
  });
  p1.drawText('Araştırma Verimliliği Üzerine Görgül Bir İnceleme', {
    x: 48,
    y: height - 108,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.12, 0.2),
  });
  p1.drawText('Ayşe Yılmaz (İstanbul Üniversitesi) · Mehmet Kaya (Ankara, 2026)', {
    x: 48,
    y: height - 134,
    size: 10.5,
    font: fontReg,
    color: rgb(0.3, 0.34, 0.4),
  });
  p1.drawText('DOI: 10.5555/antpdf.2026.0142  |  ISBN: 978-605-0000-42-1', {
    x: 48,
    y: height - 152,
    size: 9.5,
    font: fontReg,
    color: rgb(0.25, 0.42, 0.58),
  });

  // Left column (Turkish with intentional hyphenated line breaks to showcase Smart Text Cleaner!)
  const leftLines = [
    'ÖZET (TÜRKÇE)',
    'Modern akademik çalışmalarda araştır-',
    'macılar onlarca PDF makalesini inceler-',
    'ken ciddi zaman kaybı yaşamaktadır.',
    'İstanbul ve Işık üniversitelerinde yürü-',
    'tülen bu çalışma, çift yönlü kaynak bağ-',
    'lantısının yazım sürecini %42 hızlan-',
    'dırdığını göstermektedir.',
    '',
    'Çevrim dışı çalışan güvenli sistemler,',
    'kullanıcı belgelerini bulut sunuculara',
    'yüklemeden veri bütünlüğünü korur.',
    'Türkçe karakterler (ç, ğ, ı, İ, ö, ş, ü)',
    'dönüşüm sırasında bozulmamalıdır.',
  ];
  let ly = height - 196;
  leftLines.forEach((line, i) => {
    p1.drawText(line, {
      x: 48,
      y: ly,
      size: i === 0 ? 11 : 10,
      font: i === 0 ? fontBold : fontReg,
      color: rgb(0.12, 0.15, 0.22),
    });
    ly -= 16;
  });

  // Right column (English academic abstract with keywords for Offline Glossary Lookup!)
  const rightLines = [
    'ABSTRACT (ENGLISH)',
    'Empirical evidence shows that offline',
    'research platforms significantly mitigate',
    'privacy risks while preserving manuscript',
    'integrity. Our qualitative methodology',
    'evaluates bidirectional citation links',
    'and comprehensive DOCX interoperability.',
    '',
    'Each excerpt maintains a verifiable',
    'coordinate anchor back to the original',
    'page, strengthening academic validity',
    'and literature synthesis workflows.',
  ];
  let ry = height - 196;
  rightLines.forEach((line, i) => {
    p1.drawText(line, {
      x: width / 2 + 16,
      y: ry,
      size: i === 0 ? 11 : 10,
      font: i === 0 ? fontBold : fontReg,
      color: rgb(0.12, 0.15, 0.22),
    });
    ry -= 16;
  });

  p1.drawText('Sayfa 1', { x: width - 90, y: 28, size: 9, font: fontReg, color: rgb(0.45, 0.45, 0.5) });

  // --- Page 2: Structured Table for Area Table Capture Testing ---
  const p2 = doc.addPage(PageSizes.A4);
  p2.drawText('2. Bulgular ve Karşılaştırma Tablosu', {
    x: 48,
    y: height - 64,
    size: 14,
    font: fontBold,
    color: rgb(0.08, 0.12, 0.2),
  });
  p2.drawText(
    'Aşağıdaki tabloyu "Alan / Tablo Yakalama" aracıyla seçip düzenlenebilir tablo olarak sağ editöre aktarabilirsiniz:',
    { x: 48, y: height - 90, size: 10, font: fontReg, color: rgb(0.2, 0.24, 0.3) },
  );

  const tableRows = [
    ['Çalışma', 'Yöntem', 'Örneklem', 'Temel Bulgu'],
    ['Yılmaz (2024)', 'Nicel Anket', 'n = 320', 'Hızlı alıntı %38 kazanç'],
    ['Kaya (2025)', 'Nitel Görüşme', 'n = 48', 'Çift yönlü link kritik'],
    ['Demir (2026)', 'Karma Tasarım', 'n = 185', 'Çevrim dışı güven öncelikli'],
  ];
  const colX = [56, 175, 295, 390];
  let ty = height - 135;

  tableRows.forEach((row, rIdx) => {
    if (rIdx === 0) {
      p2.drawRectangle({
        x: 48,
        y: ty - 6,
        width: width - 96,
        height: 22,
        color: rgb(0.91, 0.94, 0.98),
      });
    }
    row.forEach((cell, cIdx) => {
      p2.drawText(cell, {
        x: colX[cIdx],
        y: ty,
        size: 10,
        font: rIdx === 0 ? fontBold : fontReg,
        color: rgb(0.1, 0.14, 0.22),
      });
    });
    ty -= 26;
  });

  p2.drawText('Sayfa 2', { x: width - 90, y: 28, size: 9, font: fontReg, color: rgb(0.45, 0.45, 0.5) });

  // --- Page 3: Conclusion & References ---
  const p3 = doc.addPage(PageSizes.A4);
  p3.drawText('3. Sonuç ve Değerlendirme', {
    x: 48,
    y: height - 64,
    size: 14,
    font: fontBold,
    color: rgb(0.08, 0.12, 0.2),
  });
  const p3Lines = [
    'Sonuç olarak, yerel çalışan modüler belge platformları araştırmacıların hem',
    'gizlilik hem de üretkenlik gereksinimlerini tek bir çalışma alanında karşılar.',
    'Otomatik kaydetme, sürüm geçmişi ve taşınabilir yedekleme mekanizmaları',
    'uzun soluklu tez ve makale yazımında veri kaybı riskini ortadan kaldırır.',
    '',
    'Kaynakça:',
    'Demir, S. (2026). Yerel-Öncelikli Akademik Yazılımlar. Bilişim Dergisi, 14(2), 45-62.',
    'Yılmaz, A., & Kaya, M. (2025). Çift Yönlü Kaynak İzleme Sistemleri. İstanbul.',
  ];
  let y3 = height - 96;
  p3Lines.forEach((line) => {
    p3.drawText(line, { x: 48, y: y3, size: 10.5, font: fontReg, color: rgb(0.12, 0.16, 0.24) });
    y3 -= 18;
  });
  p3.drawText('Sayfa 3', { x: width - 90, y: 28, size: 9, font: fontReg, color: rgb(0.45, 0.45, 0.5) });

  return doc.save();
}
