import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { getBundledUnicodeFonts } from './fontLoader';
import { BRAND } from '../../config/brand';

export interface VisualSignaturePlacement {
  pageNumber: number;
  /** Normalized 0..1 position from top-left of page */
  normX: number;
  normY: number;
  normWidth: number;
  normHeight: number;
  mode: 'image' | 'text';
  imagePngBytes?: Uint8Array;
  signerName?: string;
  timestampLabel?: string;
}

export interface CryptographicIntegrityEnvelope {
  format: 'ant-pdf-studio-ecdsa-seal-v1';
  algorithm: 'ECDSA-P256-SHA256';
  legalNotice: string;
  signerName: string;
  fileName: string;
  signedAt: string;
  pdfSha256Hex: string;
  signatureBase64: string;
  publicKeyJwk: JsonWebKey;
}

export interface SignatureVerificationResult {
  valid: boolean;
  tampered: boolean;
  computedSha256Hex: string;
  expectedSha256Hex: string;
  signerName: string;
  signedAt: string;
  algorithm: string;
  reason: string;
}

/**
 * Places a visual signature (drawn PNG, uploaded PNG, or styled text stamp) onto a PDF copy.
 * Explicitly non-cryptographic unless paired with a cryptographic digital seal.
 */
export async function applyVisualSignatureToPdf(
  sourceBytes: Uint8Array,
  placement: VisualSignaturePlacement,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes);
  const pages = doc.getPages();
  const page = pages[Math.max(0, Math.min(pages.length - 1, placement.pageNumber - 1))];
  const { width: pageW, height: pageH } = page.getSize();

  const boxW = Math.max(80, placement.normWidth * pageW);
  const boxH = Math.max(36, placement.normHeight * pageH);
  const x = Math.max(12, Math.min(pageW - boxW - 12, placement.normX * pageW));
  const y = Math.max(12, Math.min(pageH - boxH - 12, pageH - placement.normY * pageH - boxH));

  doc.registerFontkit(fontkit);
  const { regular, bold } = await getBundledUnicodeFonts();
  const fontReg = await doc.embedFont(regular);
  const fontBold = await doc.embedFont(bold);

  if (placement.mode === 'image' && placement.imagePngBytes) {
    const img = await doc.embedPng(placement.imagePngBytes);
    const scaled = img.scaleToFit(boxW, boxH - 12);
    page.drawImage(img, {
      x: x + (boxW - scaled.width) / 2,
      y: y + 12 + (boxH - 12 - scaled.height) / 2,
      width: scaled.width,
      height: scaled.height,
    });
  } else {
    const text = (placement.signerName || 'Signature').trim();
    page.drawRectangle({
      x,
      y,
      width: boxW,
      height: boxH,
      borderColor: rgb(0.15, 0.35, 0.72),
      borderWidth: 1,
      color: rgb(0.97, 0.98, 1),
    });
    page.drawText(text, {
      x: x + 10,
      y: y + boxH / 2,
      size: Math.min(18, Math.max(11, boxH * 0.34)),
      font: fontBold,
      color: rgb(0.08, 0.2, 0.48),
    });
  }

  const footer = [
    placement.signerName?.trim() ? `İmza / Signer: ${placement.signerName.trim()}` : '',
    placement.timestampLabel || new Date().toISOString().slice(0, 16).replace('T', ' '),
  ]
    .filter(Boolean)
    .join(' · ');

  page.drawText(footer, {
    x: x + 4,
    y: y + 2,
    size: 7,
    font: fontReg,
    color: rgb(0.35, 0.4, 0.48),
  });

  return doc.save();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Generates an offline WebCrypto ECDSA P-256 / SHA-256 cryptographic integrity seal
 * for the exact PDF byte stream, enabling mathematical tamper detection (even 1-byte edits).
 */
export async function signPdfWithCryptographicSeal(
  pdfBytes: Uint8Array,
  signerName: string,
  fileName: string,
): Promise<CryptographicIntegrityEnvelope> {
  const subtle = globalThis.crypto.subtle;
  const keyPair = await subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );

  const safeCopy = new Uint8Array(pdfBytes.byteLength);
  safeCopy.set(pdfBytes);

  const digestBuf = await subtle.digest('SHA-256', safeCopy);
  const pdfSha256Hex = bytesToHex(new Uint8Array(digestBuf));

  const sigBuf = await subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    keyPair.privateKey,
    safeCopy,
  );

  const publicKeyJwk = await subtle.exportKey('jwk', keyPair.publicKey);

  return {
    format: 'ant-pdf-studio-ecdsa-seal-v1',
    algorithm: 'ECDSA-P256-SHA256',
    legalNotice:
      `Self-signed local cryptographic integrity seal generated by ${BRAND.name}. ` +
      'Detects post-signing document tampering mathematically, but is NOT a legally qualified e-Signature (5070 sayılı Kanun / eIDAS QES).',
    signerName: signerName.trim() || 'Local Signer',
    fileName,
    signedAt: new Date().toISOString(),
    pdfSha256Hex,
    signatureBase64: bytesToBase64(new Uint8Array(sigBuf)),
    publicKeyJwk,
  };
}

/**
 * Cryptographically verifies a PDF against its ECDSA P-256 integrity envelope and detects any modification.
 */
export async function verifyPdfCryptographicSeal(
  pdfBytes: Uint8Array,
  envelope: CryptographicIntegrityEnvelope,
): Promise<SignatureVerificationResult> {
  const subtle = globalThis.crypto.subtle;
  const safeCopy = new Uint8Array(pdfBytes.byteLength);
  safeCopy.set(pdfBytes);

  const digestBuf = await subtle.digest('SHA-256', safeCopy);
  const computedSha256Hex = bytesToHex(new Uint8Array(digestBuf));

  const publicKey = await subtle.importKey(
    'jwk',
    envelope.publicKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );

  const sigBytes = base64ToBytes(envelope.signatureBase64);
  const sigCopy = new Uint8Array(sigBytes.byteLength);
  sigCopy.set(sigBytes);

  const cryptoValid = await subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    publicKey,
    sigCopy,
    safeCopy,
  );

  const hashMatches = computedSha256Hex === envelope.pdfSha256Hex;
  const valid = cryptoValid && hashMatches;

  return {
    valid,
    tampered: !valid,
    computedSha256Hex,
    expectedSha256Hex: envelope.pdfSha256Hex,
    signerName: envelope.signerName,
    signedAt: envelope.signedAt,
    algorithm: envelope.algorithm,
    reason: valid
      ? 'Cryptographic signature and SHA-256 digest verified: document is unchanged since signing.'
      : 'TAMPER DETECTED: PDF bytes no longer match the signed SHA-256 digest / ECDSA signature.',
  };
}
