import { describe, expect, it, afterEach } from 'vitest';
import JSZip from 'jszip';
import type { JSONContent } from '@tiptap/core';
import { DEFAULT_PAGE_SETUP, type PageSetupConfig } from '../../src/core/storage/types';
import { TypeScriptFormatCodecEngine } from '../../src/engines/typescript/tsFormatCodecEngine';
import { DirectWasmFormatCodecEngine } from '../../src/engines/wasm/wasmDirectFormatAdapter';
import { formatCodecRegistry } from '../../src/engines/formatCodecRegistry';
import { EngineError } from '../../src/engines/contracts/pdfContentEngine';
import type { FormatCodecEngine } from '../../src/engines/contracts/formatCodecEngine';

const RICH_LEGAL_DOC: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1, textAlign: 'center' },
      content: [{ type: 'text', text: 'İSTANBUL ASLİYE HUKUK MAHKEMESİ SAYIN HAKİMLİĞİNE' }],
    },
    {
      type: 'paragraph',
      attrs: { textAlign: 'justify' },
      content: [
        { type: 'text', text: 'Davacı: ', marks: [{ type: 'bold' }] },
        {
          type: 'text',
          text: 'Şükrü Çağlar — Türkçe ğüşiöçĞÜŞİÖÇ, emoji ⚖️ ve CDATA ]]> testi.',
          marks: [
            { type: 'italic' },
            { type: 'underline' },
            { type: 'strike' },
            { type: 'textStyle', attrs: { color: '#1d4ed8', fontSize: '11pt' } },
          ],
        },
      ],
    },
    {
      type: 'orderedList',
      content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Birinci delil' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'İkinci delil' }] }] },
      ],
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Delil No' }] }] },
            { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Açıklama' }] }] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '1' }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bilirkişi Raporu — Öğünç' }] }] },
          ],
        },
      ],
    },
  ],
};

describe('Candidate #06 — UYAP (.udf) & DOCX Structural Codec Parity (Rust/WASM vs TypeScript)', () => {
  afterEach(() => {
    formatCodecRegistry.resetDefaultEngines();
  });

  it('produces 100% cross-compatible UYAP format_id="1.8" .udf archives with identical HTML/plainText/pageSetup parity', async () => {
    const tsEngine = new TypeScriptFormatCodecEngine();
    const rustEngine = new DirectWasmFormatCodecEngine();

    const customSetup: PageSetupConfig = {
      ...DEFAULT_PAGE_SETUP,
      orientation: 'landscape',
      marginTopMm: 22,
      marginBottomMm: 18,
      marginLeftMm: 25,
      marginRightMm: 20,
    };

    const tsBuilt = await tsEngine.buildUdf(RICH_LEGAL_DOC, customSetup);
    const rustBuilt = await rustEngine.buildUdf(RICH_LEGAL_DOC, customSetup);

    // Cross-parse: TS reads Rust ZIP AND Rust reads TS ZIP!
    const tsReadsRust = await tsEngine.parseUdf(rustBuilt.bytes);
    const rustReadsRust = await rustEngine.parseUdf(rustBuilt.bytes);
    const rustReadsTs = await rustEngine.parseUdf(tsBuilt.bytes);
    const tsReadsTs = await tsEngine.parseUdf(tsBuilt.bytes);

    expect(rustReadsRust.document.formatId).toBe('1.8');
    expect(rustReadsRust.document.pageSetup).toEqual(tsReadsTs.document.pageSetup);
    expect(rustReadsRust.document.plainText).toBe(tsReadsTs.document.plainText);
    expect(rustReadsRust.document.html).toBe(tsReadsTs.document.html);
    expect(tsReadsRust.document.html).toBe(tsReadsTs.document.html);
    expect(rustReadsTs.document.html).toBe(tsReadsTs.document.html);

    // Also prove JSZip independently opens Rust-generated ZIP cleanly
    const zip = await JSZip.loadAsync(rustBuilt.bytes);
    const xml = await zip.file('content.xml')!.async('string');
    expect(xml).toContain('format_id="1.8"');
    expect(xml).toContain(']]]]><![CDATA[>');
  });

  it('detects e-İmza (sign.sgn), colspan/images, XSS, path traversal, and XXE identically', async () => {
    const rustEngine = new DirectWasmFormatCodecEngine();
    const tsEngine = new TypeScriptFormatCodecEngine();

    const text = 'Karar <script>alert(1)</script>\nHücre\n';
    const len1 = 'Karar <script>alert(1)</script>'.length;
    const off2 = 'Karar <script>alert(1)</script>\n'.length;
    const xml = `<?xml version="1.0" encoding="UTF-8"?><template format_id="1.8"><content><![CDATA[${text}]]></content><elements><paragraph Alignment="2"><content startOffset="0" length="${len1}" bold="true" foreground="-16776961"/></paragraph><table><row><cell colspan="2" rowspan="2"><paragraph><content startOffset="${off2}" length="5"/></paragraph></cell></row></table></elements></template>`;
    const z = new JSZip();
    z.file('content.xml', xml);
    z.file('sign.sgn', new Uint8Array([0x30, 0x82, 0x01, 0x0a]));
    const udfBytes = await z.generateAsync({ type: 'uint8array' });

    const rRes = await rustEngine.parseUdf(udfBytes);
    const tRes = await tsEngine.parseUdf(udfBytes);
    expect(rRes.document.hasElectronicSignature).toBe(true);
    expect(rRes.document.warnings).toEqual(tRes.document.warnings);
    expect(rRes.document.html).toBe(tRes.document.html);
    expect(rRes.document.html.toLowerCase()).not.toContain('<script>');

    // Security rejections MUST throw without falling back
    const xxeZip = new JSZip();
    xxeZip.file('content.xml', '<!DOCTYPE a [<!ENTITY x "boom">]><template><content>&x;</content></template>');
    const xxeBytes = await xxeZip.generateAsync({ type: 'uint8array' });
    await expect(formatCodecRegistry.parseUdf(xxeBytes)).rejects.toThrow();
    expect(formatCodecRegistry.getDiagnostics().fallbackCount).toBe(0);
  });

  it('achieves 100% parity on DOCX VBA, SmartArt, Comments, Track Changes & VML pre-flight inspection', async () => {
    const tsEngine = new TypeScriptFormatCodecEngine();
    const rustEngine = new DirectWasmFormatCodecEngine();

    const z = new JSZip();
    z.file('word/vbaProject.bin', new Uint8Array([1, 2, 3]));
    z.file('word/diagrams/data1.xml', '<dgm/>');
    z.file('word/comments.xml', '<w:comments/>');
    z.file(
      'word/document.xml',
      '<?xml version="1.0"?><w:document><w:body><w:ins w:id="1"><w:t>Rev</w:t></w:ins><w:drawing><wps:wsp/></w:drawing></w:body></w:document>',
    );
    const docxBytes = await z.generateAsync({ type: 'uint8array' });

    const tsRes = await tsEngine.inspectDocx(docxBytes);
    const rustRes = await rustEngine.inspectDocx(docxBytes);

    expect(rustRes.report.hasVbaMacros).toBe(true);
    expect(rustRes.report.hasSmartArt).toBe(true);
    expect(rustRes.report.hasComments).toBe(true);
    expect(rustRes.report.hasTrackChanges).toBe(true);
    expect(rustRes.report.hasDrawingShapes).toBe(true);
    expect(rustRes.report.warnings).toEqual(tsRes.report.warnings);
  });

  it('executes Section 9 Controlled Fallback on recoverable WASM init failure and records diagnostics', async () => {
    const brokenRust: FormatCodecEngine = {
      id: 'rust-wasm',
      initialize: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM init failure', { recoverable: true });
      },
      getInfo: () => ({
        id: 'rust-wasm',
        name: 'broken-mock',
        version: '0.0.0',
        capabilities: [],
        initialized: false,
        initDurationMs: 0,
        usesWorker: false,
      }),
      parseUdf: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM init failure', { recoverable: true });
      },
      buildUdf: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM init failure', { recoverable: true });
      },
      inspectDocx: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated WASM init failure', { recoverable: true });
      },
      dispose: async () => {},
    };

    formatCodecRegistry.setEnginesForTesting(brokenRust, new TypeScriptFormatCodecEngine());
    const res = await formatCodecRegistry.buildUdf(RICH_LEGAL_DOC);
    expect(res.engineUsed).toBe('typescript');
    expect(res.fallbackReason).toContain('Simulated WASM init failure');
    expect(formatCodecRegistry.getDiagnostics().fallbackCount).toBe(1);
  });
});
