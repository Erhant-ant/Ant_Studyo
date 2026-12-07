import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import type { NormalizedRect } from '../storage/types';
import type { PositionedTextItem } from '../text/smartTextCleaner';

export type SensitiveCategory = 'tc-kimlik' | 'iban' | 'email' | 'phone' | 'credit-card' | 'custom';

export interface SensitiveFinding {
  id: string;
  category: SensitiveCategory;
  pageNumber: number;
  matchedText: string;
  rect: NormalizedRect;
}

export interface RedactionBox {
  pageNumber: number;
  rect: NormalizedRect;
  targetText?: string;
}

export interface RedactionVerificationReport {
  verifiedClean: boolean;
  redactedPages: number[];
  leakedTerms: string[];
  metadataStripped: boolean;
}

/**
 * Validates Turkish Republic Identity Number (T.C. Kimlik No) 11-digit official checksum
 * to eliminate false positives on arbitrary 11-digit numbers.
 */
export function isValidTcKimlikNo(candidate: string): boolean {
  if (!/^[1-9]\d{10}$/.test(candidate)) return false;
  const d = Array.from(candidate, Number);
  const oddSum = d[0] + d[2] + d[4] + d[6] + d[8];
  const evenSum = d[1] + d[3] + d[5] + d[7];
  const d10 = ((oddSum * 7 - evenSum) % 10 + 10) % 10;
  const d11 = (oddSum + evenSum + d[9]) % 10;
  return d[9] === d10 && d[10] === d11;
}

/**
 * Standard Luhn check for 13-19 digit payment card numbers.
 */
export function isValidLuhnCard(raw: string): boolean {
  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const IBAN_TR_RE = /\bTR\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_RE = /(?:\+90|0)\s*\(?5\d{2}\)?[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}\b/g;
const TC_RE = /\b[1-9]\d{10}\b/g;
const CARD_RE = /\b(?:\d[ -]*?){13,19}\b/g;

function foldForRedaction(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0130\u0131]/g, 'i')
    .toLowerCase();
}

/**
 * Scans positioned PDF text items on a page for sensitive data patterns (T.C. Kimlik, IBAN, Email, Phone, Credit Card)
 * and optional user-defined custom keywords.
 */
export function detectSensitiveDataOnPage(
  pageNumber: number,
  items: PositionedTextItem[],
  pageWidth: number,
  pageHeight: number,
  customTerms: string[] = [],
): SensitiveFinding[] {
  const findings: SensitiveFinding[] = [];
  let seq = 0;

  const pushFinding = (category: SensitiveCategory, matchedText: string, item: PositionedTextItem) => {
    findings.push({
      id: `red_${pageNumber}_${seq++}`,
      category,
      pageNumber,
      matchedText,
      rect: {
        x: Math.max(0, (item.x - 2) / pageWidth),
        y: Math.max(0, (item.y - 2) / pageHeight),
        width: Math.min(1, (item.width + 4) / pageWidth),
        height: Math.min(1, (item.height + 4) / pageHeight),
      },
    });
  };

  const normalizedCustom = customTerms
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  for (const item of items) {
    const s = item.str;
    if (!s.trim()) continue;

    for (const m of s.matchAll(TC_RE)) {
      if (isValidTcKimlikNo(m[0])) pushFinding('tc-kimlik', m[0], item);
    }
    for (const m of s.matchAll(IBAN_TR_RE)) {
      pushFinding('iban', m[0], item);
    }
    for (const m of s.matchAll(EMAIL_RE)) {
      pushFinding('email', m[0], item);
    }
    for (const m of s.matchAll(PHONE_RE)) {
      pushFinding('phone', m[0], item);
    }
    for (const m of s.matchAll(CARD_RE)) {
      const compact = m[0].replace(/[\s-]/g, '');
      if (compact.length >= 13 && compact.length <= 19 && isValidLuhnCard(compact)) {
        pushFinding('credit-card', m[0].trim(), item);
      }
    }
    for (const term of normalizedCustom) {
      if (
        s.toLocaleLowerCase('tr-TR').includes(term.toLocaleLowerCase('tr-TR')) ||
        foldForRedaction(s).includes(foldForRedaction(term))
      ) {
        pushFinding('custom', term, item);
      }
    }
  }

  return findings;
}

/**
 * TRUE PHYSICAL REDACTION (Section 21):
 * Replaces every page containing redactions with a freshly rasterized PNG image where
 * redacted boxes are physically painted solid black onto pixels — completely destroying
 * underlying text operators, hidden OCR layers, and content streams — AND strips all
 * identifying PDF Info, XMP Metadata, JavaScript, and EmbeddedFiles from the new document.
 */
export async function buildPhysicallyRedactedPdf(
  sourcePdfBytes: Uint8Array,
  redactedPageBitmaps: Map<number, Uint8Array>,
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(sourcePdfBytes, { updateMetadata: false });
  const outDoc = await PDFDocument.create();
  const total = srcDoc.getPageCount();

  for (let i = 0; i < total; i++) {
    const pageNum = i + 1;
    const redactedPng = redactedPageBitmaps.get(pageNum);
    if (redactedPng) {
      const origPage = srcDoc.getPage(i);
      const { width, height } = origPage.getSize();
      const page = outDoc.addPage([width, height]);
      const img = await outDoc.embedPng(redactedPng);
      page.drawImage(img, { x: 0, y: 0, width, height });
    } else {
      const [copied] = await outDoc.copyPages(srcDoc, [i]);
      outDoc.addPage(copied);
    }
  }

  // Strip ALL identifying metadata, XMP streams, JavaScript actions, and embedded attachments
  outDoc.setTitle('');
  outDoc.setAuthor('');
  outDoc.setSubject('');
  outDoc.setKeywords([]);
  outDoc.setCreator('');
  outDoc.setProducer('');
  outDoc.context.trailerInfo.Info = undefined;
  const catalog = outDoc.catalog;
  catalog.delete(PDFName.of('Metadata'));
  catalog.delete(PDFName.of('OpenAction'));
  catalog.delete(PDFName.of('AA'));
  const names = catalog.get(PDFName.of('Names'));
  if (names instanceof PDFDict) {
    names.delete(PDFName.of('JavaScript'));
    names.delete(PDFName.of('EmbeddedFiles'));
  }

  return outDoc.save();
}

/**
 * Audits a newly redacted PDF binary AND extracted text layer to verify that
 * ZERO forbidden redacted strings survive anywhere in streams, metadata, or text layers.
 */
export function verifyRedactionBytesClean(
  redactedPdfBytes: Uint8Array,
  extractedFullText: string,
  forbiddenTerms: string[],
  redactedPages: number[],
): RedactionVerificationReport {
  const rawLatin = new TextDecoder('latin1').decode(redactedPdfBytes);
  const rawUtf8 = new TextDecoder('utf-8', { fatal: false }).decode(redactedPdfBytes);
  const foldedText = foldForRedaction(extractedFullText);
  const foldedUtf8 = foldForRedaction(rawUtf8);

  const leakedTerms: string[] = [];

  for (const term of forbiddenTerms) {
    const clean = term.trim();
    if (!clean) continue;
    const folded = foldForRedaction(clean);
    if (
      foldedText.includes(folded) ||
      rawLatin.toLowerCase().includes(folded) ||
      foldedUtf8.includes(folded)
    ) {
      leakedTerms.push(clean);
    }
  }

  const hasInfoDict = /\/Author\s*\(|\/Title\s*\(|\/Subject\s*\(/.test(rawLatin);

  return {
    verifiedClean: leakedTerms.length === 0 && !hasInfoDict,
    redactedPages,
    leakedTerms,
    metadataStripped: !hasInfoDict,
  };
}
