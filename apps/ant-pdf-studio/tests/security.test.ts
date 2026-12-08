import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { sanitizeHtmlToString, sanitizeSvgToString } from '../src/core/security/htmlSanitizer';
import { validateSafeExternalUrl } from '../src/core/security/urlGuard';
import { assertSafeArchiveEntryPath, isSafeArchiveEntryPath, sanitizeFilename } from '../src/core/security/pathGuard';
import { loadAndAuditZip } from '../src/core/security/zipGuard';
import { escapeSafeCsvCell, neutralizeSpreadsheetFormula } from '../src/core/security/csvGuard';
import { DEFAULT_PROVIDER_PRESETS, validateAiEndpointUrl } from '../src/core/ai/aiConnector';
import { exportEditorToMarkdown, exportEditorToStandaloneHtml } from '../src/core/export/documentExporters';
import { exportFormFieldsToCsv } from '../src/core/pdf/pdfForms';
import { importWorkspaceArchive } from '../src/core/storage/workspaceStore';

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

  it('sanitizes malicious SVG markup (strips <script>, <foreignObject>, onload, javascript: href) while preserving vector shapes', () => {
    const dirtySvg = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><foreignObject><body><img src=x onerror=alert(3)></body></foreignObject><a href="javascript:alert(4)"><rect width="100" height="50" fill="#1d4ed8"/></a></svg>`;
    const cleanSvg = sanitizeSvgToString(dirtySvg);
    expect(cleanSvg).toContain('<rect');
    expect(cleanSvg.toLowerCase()).not.toContain('<script');
    expect(cleanSvg.toLowerCase()).not.toContain('foreignobject');
    expect(cleanSvg.toLowerCase()).not.toContain('onload');
    expect(cleanSvg.toLowerCase()).not.toContain('onerror');
    expect(cleanSvg.toLowerCase()).not.toContain('javascript:');
  });

  it('enforces HTTPS for cloud AI endpoints and strict loopback/HTTPS for local AI endpoints', () => {
    expect(validateAiEndpointUrl(DEFAULT_PROVIDER_PRESETS.ollama).hostname).toBe('127.0.0.1');
    expect(validateAiEndpointUrl(DEFAULT_PROVIDER_PRESETS.openai).protocol).toBe('https:');

    // Cleartext HTTP for cloud provider MUST be blocked so API keys never leak unencrypted
    expect(() =>
      validateAiEndpointUrl({ ...DEFAULT_PROVIDER_PRESETS.openai, endpointUrl: 'http://api.openai.com/v1/chat/completions' }),
    ).toThrow(/HTTPS/i);

    // Non-loopback HTTP for local provider (SSRF / metadata IP) MUST be blocked
    expect(() =>
      validateAiEndpointUrl({ ...DEFAULT_PROVIDER_PRESETS.ollama, endpointUrl: 'http://169.254.169.254/latest/meta-data/' }),
    ).toThrow(/loopback/i);

    // Dangerous URI schemes MUST be blocked
    expect(() =>
      validateAiEndpointUrl({ ...DEFAULT_PROVIDER_PRESETS.ollama, endpointUrl: 'file:///etc/passwd' }),
    ).toThrow(/protocol/i);
  });

  it('neutralizes CSV/Spreadsheet Formula Injection (CWE-1236) while keeping negative numbers intact', () => {
    expect(neutralizeSpreadsheetFormula("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(neutralizeSpreadsheetFormula('+1+1')).toBe("'+1+1");
    expect(neutralizeSpreadsheetFormula('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(neutralizeSpreadsheetFormula('-2+3+cmd|/C calc!A0')).toBe("'-2+3+cmd|/C calc!A0");
    expect(neutralizeSpreadsheetFormula('-42.5')).toBe('-42.5');
    expect(escapeSafeCsvCell('=HYPERLINK("http://evil")')).toBe('"\'=HYPERLINK(""http://evil"")"');

    const csv = exportFormFieldsToCsv([
      { name: 'evil', kind: 'text', value: '=1+1', options: [], required: false, readOnly: false },
    ]);
    expect(csv).toContain("'=1+1");
  });

  it('injects strict CSP into exported Standalone HTML and strips unsafe links from HTML/Markdown exports', () => {
    const html = exportEditorToStandaloneHtml(
      '<p>Hello</p><script>alert(1)</script><a href="javascript:evil()">bad</a>',
      'Report <script>',
      'tr" onmouseover="alert(1)',
    );
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain('<html lang="tr">');
    expect(html.toLowerCase()).not.toContain('<script');
    expect(html.toLowerCase()).not.toContain('javascript:');
    expect(html.toLowerCase()).not.toContain('onmouseover');

    const md = exportEditorToMarkdown({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Safe', marks: [{ type: 'link', attrs: { href: 'https://doi.org/10.1000/1' } }] },
            { type: 'text', text: ' ' },
            { type: 'text', text: 'Bad', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] },
          ],
        },
      ],
    });
    expect(md).toContain('[Safe](https://doi.org/10.1000/1)');
    expect(md).not.toContain('javascript:');
  });

  it('blocks prototype pollution and archivePath traversal in imported .antstudio.zip backups before DB writes', async () => {
    const evilBackup = new JSZip();
    evilBackup.file(
      'workspace.json',
      JSON.stringify({
        formatVersion: 1,
        workspace: { id: 'ws_sec', name: 'Test', createdAt: 1, updatedAt: 1, recentFiles: [] },
        embeddedFiles: [
          { docId: 'd1', name: 'a.pdf', mimeType: 'application/pdf', fileHash: 'x', archivePath: '../../etc/passwd' },
        ],
      }),
    );
    const bytes = await evilBackup.generateAsync({ type: 'uint8array' });
    await expect(importWorkspaceArchive(bytes)).rejects.toThrow(/Unsafe archive entry path/i);

    // Also confirm prototype-pollution payload inside workspace.json cannot pollute Object.prototype
    const protoBackup = new JSZip();
    protoBackup.file(
      'workspace.json',
      '{"formatVersion":1,"__proto__":{"antPolluted":true},"workspace":{"id":"ws_proto","name":"Safe","createdAt":1,"updatedAt":1,"recentFiles":[]}}',
    );
    const protoBytes = await protoBackup.generateAsync({ type: 'uint8array' });
    await importWorkspaceArchive(protoBytes);
    expect(({} as Record<string, unknown>).antPolluted).toBeUndefined();
  });
});
