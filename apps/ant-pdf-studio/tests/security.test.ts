import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { sanitizeHtmlToString } from '../src/core/security/htmlSanitizer';
import { validateSafeExternalUrl } from '../src/core/security/urlGuard';
import { assertSafeArchiveEntryPath, isSafeArchiveEntryPath, sanitizeFilename } from '../src/core/security/pathGuard';
import { loadAndAuditZip } from '../src/core/security/zipGuard';

describe('Security Controls: XSS, URL Protocol, Path Traversal, Zip Bomb & Malformed Fuzz', () => {
  it('strips scripts, iframes, SVGs, event handlers, and javascript: URIs from untrusted HTML', () => {
    const payload = `
      <h1>Safe Heading</h1>
      <script>alert('xss')</script>
      <img src="x" onerror="alert(1)" />
      <a href="javascript:alert(2)">Click</a>
      <iframe srcdoc="<script>evil()</script>"></iframe>
      <svg onload="alert(3)"></svg>
      <p onclick="steal()">Visible text</p>
    `;
    const clean = sanitizeHtmlToString(payload);
    expect(clean).toContain('Safe Heading');
    expect(clean).toContain('Visible text');
    expect(clean.toLowerCase()).not.toContain('<script');
    expect(clean.toLowerCase()).not.toContain('onerror');
    expect(clean.toLowerCase()).not.toContain('onclick');
    expect(clean.toLowerCase()).not.toContain('javascript:');
    expect(clean.toLowerCase()).not.toContain('<iframe');
    expect(clean.toLowerCase()).not.toContain('<svg');
  });

  it('strictly allowlists external link protocols', () => {
    expect(validateSafeExternalUrl('https://doi.org/10.1000/182').safe).toBe(true);
    expect(validateSafeExternalUrl('mailto:research@example.org').safe).toBe(true);
    expect(validateSafeExternalUrl('javascript:alert(1)').safe).toBe(false);
    expect(validateSafeExternalUrl('vbscript:msgbox(1)').safe).toBe(false);
    expect(validateSafeExternalUrl('data:text/html,<script>alert(1)</script>').safe).toBe(false);
    expect(validateSafeExternalUrl('file:///C:/Windows/win.ini').safe).toBe(false);
  });

  it('blocks path traversal, absolute paths, null bytes, and Windows reserved filenames', () => {
    expect(isSafeArchiveEntryPath('word/document.xml')).toBe(true);
    expect(isSafeArchiveEntryPath('../../etc/passwd')).toBe(false);
    expect(isSafeArchiveEntryPath('..\\Windows\\system32\\cmd.exe')).toBe(false);
    expect(isSafeArchiveEntryPath('/absolute/path.txt')).toBe(false);
    expect(isSafeArchiveEntryPath('C:\\evil.txt')).toBe(false);
    expect(isSafeArchiveEntryPath('foo/CON.txt')).toBe(false);
    expect(isSafeArchiveEntryPath('file\0.pdf')).toBe(false);
    expect(() => assertSafeArchiveEntryPath('../escape.txt')).toThrow();

    expect(sanitizeFilename('CON')).toBe('_CON');
    expect(sanitizeFilename('İstanbul: Rapor?.docx')).toBe('İstanbul_ Rapor_.docx');
  });

  it('rejects Zip Bombs (extreme compression ratio) and traversal entries BEFORE extraction', async () => {
    // 1. High compression ratio Zip Bomb (3 MB of zeroes compresses to ~3 KB => ratio ~1000:1 > 100:1)
    const bombZip = new JSZip();
    bombZip.file('bomb.txt', new Uint8Array(3 * 1024 * 1024));
    const bombBytes = await bombZip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });
    await expect(loadAndAuditZip(bombBytes)).rejects.toThrow(/zip bomb|ratio/i);

    // 2. Traversal entry inside ZIP
    const travZip = new JSZip();
    travZip.file('../escape.txt', 'malicious');
    const travBytes = await travZip.generateAsync({ type: 'uint8array' });
    await expect(loadAndAuditZip(travBytes)).rejects.toThrow(/Unsafe archive entry path/i);
  });

  it('fails gracefully on malformed / truncated / fuzz PDF byte streams', async () => {
    const fuzzInputs = [
      new Uint8Array(0),
      new TextEncoder().encode('NOT A PDF FILE AT ALL'),
      new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<< /Truncated'),
      new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0xff, 0xfe, 0x00, 0x13]),
    ];
    for (const bad of fuzzInputs) {
      await expect(PDFDocument.load(bad)).rejects.toThrow();
    }
  });
});
