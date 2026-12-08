import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { JSONContent } from '@tiptap/core';
import {
  applyPdfContentEdits,
  exciseTextOperatorsFromStream,
  extractEditablePdfBlocks,
} from '../src/core/pdf/pdfContentEditor';
import { generateSampleAcademicPdf } from '../src/core/pdf/pdfTools';
import { exportEditorToUdf, importUdfEditable } from '../src/core/formats/udfCodec';
import { registerExtendedFormatAdapters } from '../src/core/formats/extendedCodecs';
import { formatRegistry } from '../src/core/formats/registry';
import { exportEditorToDocx } from '../src/core/docx/docxCodec';
import { exportEditorToUnicodePdf } from '../src/core/export/documentExporters';
import { indexSingleLocalFile, searchIndexedDocuments } from '../src/core/search/localFolderIndexer';
import { DEFAULT_PAGE_SETUP, type PageSetupConfig } from '../src/core/storage/types';

// Genuine valid 1x1 solid PNG binary
const TINY_VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0x60, 0x60, 0x60, 0x00,
  0x00, 0x00, 0x04, 0x00, 0x01, 0x27, 0x34, 0x27, 0x0a, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC';

async function extractAllTextFromPdfPage(bytes: Uint8Array, pageNum: number): Promise<string> {
  const task = getDocument({ data: new Uint8Array(bytes), disableAutoFetch: true, useSystemFonts: true });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(pageNum);
    const tc = await page.getTextContent();
    return tc.items
      .map((it) => ('str' in it && typeof it.str === 'string' ? it.str : ''))
      .join(' ');
  } finally {
    await task.destroy();
  }
}

describe('Direct In-Place PDF Content-Stream Editing (No White-Box Fakery)', () => {
  it('surgically excises targeted Tj/TJ operators while preserving adjacent cells & vector paths', () => {
    const sampleStream = [
      'q 1 0 0 1 0 0 cm',
      '50 690 m 540 690 l S',
      'BT /F1 12 Tf 72 700 Td (Left Cell) Tj 240 0 Td (Right Cell) Tj ET',
      'BT /F1 10 Tf 1 0 0 1 72 660 Tm [(Bottom ) -20 (Line)] TJ ET',
      'Q',
    ].join('\n');

    const targets = [
      { blockId: 'left', minX: 66, maxX: 150, minY: 695, maxY: 706, excisedCount: 0 },
    ];
    const { rewritten, totalExcised } = exciseTextOperatorsFromStream(sampleStream, targets);

    expect(totalExcised).toBe(1);
    expect(targets[0].excisedCount).toBe(1);
    expect(rewritten).not.toContain('(Left Cell) Tj');
    // Adjacent right table cell, vector border line, and line below remain 100% intact!
    expect(rewritten).toContain('50 690 m 540 690 l S');
    expect(rewritten).toContain('240 0 Td (Right Cell) Tj');
    expect(rewritten).toContain('[(Bottom ) -20 (Line)] TJ');
  });

  it('truly edits existing Turkish/English PDF text, deletes a block, adds text, table & image, and supports 2nd-pass re-editing', async () => {
    const samplePdf = await generateSampleAcademicPdf();
    const originalLen = samplePdf.byteLength;

    // 1. Extract editable text blocks directly from Page 1 via PDF.js
    const task = getDocument({ data: new Uint8Array(samplePdf), disableAutoFetch: true, useSystemFonts: true });
    const doc = await task.promise;
    const page1 = await doc.getPage(1);
    const blocks = await extractEditablePdfBlocks(page1, 1);
    await task.destroy();

    expect(blocks.length).toBeGreaterThanOrEqual(5);

    const abstractBlock = blocks.find((b) => b.originalText.includes('ABSTRACT (ENGLISH)'));
    const doiBlock = blocks.find((b) => b.originalText.includes('DOI:'));
    expect(abstractBlock).toBeDefined();
    expect(doiBlock).toBeDefined();

    // 2. Modify ABSTRACT heading, delete DOI line, add a new Turkish block, add a 2x2 table & PNG image
    const editedBlocks = blocks.map((b) => {
      if (b.id === abstractBlock!.id) {
        return {
          ...b,
          text: 'GÜNCELLENMİŞ ÖZET ĞÜŞİÖÇ 2027',
          bold: true,
          colorHex: '#1d4ed8',
          modified: true,
        };
      }
      if (b.id === doiBlock!.id) {
        return { ...b, deleted: true, modified: true };
      }
      return b;
    });

    editedBlocks.push({
      id: 'new_tr_block',
      pageNumber: 1,
      originalText: '',
      text: 'Yeni Eklenen Türkçe Not: İstanbul Çalışması',
      pdfX: 72,
      pdfY: 220,
      pdfWidth: 280,
      pdfHeight: 16,
      normRect: { x: 0.12, y: 0.72, width: 0.5, height: 0.03 },
      fontSize: 11,
      bold: false,
      italic: false,
      colorHex: '#111827',
      align: 'left',
      isNew: true,
      modified: true,
    });

    const result = await applyPdfContentEdits(samplePdf, {
      textBlocks: editedBlocks,
      tables: [
        {
          id: 'tbl_1',
          pageNumber: 1,
          normRect: { x: 0.12, y: 0.78, width: 0.72, height: 0.12 },
          rows: [
            ['Bölge', 'Doğruluk'],
            ['İstanbul', '%99.4'],
          ],
        },
      ],
      images: [
        {
          id: 'img_1',
          pageNumber: 1,
          normRect: { x: 0.75, y: 0.05, width: 0.12, height: 0.08 },
          mimeType: 'image/png',
          bytes: TINY_VALID_PNG,
        },
      ],
      allowVisualFallback: false,
    });

    // Original source buffer must remain strictly unmodified (non-destructive)
    expect(samplePdf.byteLength).toBe(originalLen);
    // Genuine PDF content-stream edits: ZERO white-box fallbacks!
    expect(result.trueStreamEdits).toBe(2);
    expect(result.fallbackEdits).toBe(0);
    expect(result.newObjectsAdded).toBe(3);

    // 3. Re-open edited PDF with PDF.js and verify REAL content-stream replacement!
    const page1Text = await extractAllTextFromPdfPage(result.bytes, 1);
    const page2Text = await extractAllTextFromPdfPage(result.bytes, 2);

    // New edited Turkish text, new text block, and table cells ARE real searchable PDF text!
    expect(page1Text).toContain('GÜNCELLENMİŞ ÖZET ĞÜŞİÖÇ 2027');
    expect(page1Text).toContain('Yeni Eklenen Türkçe Not: İstanbul Çalışması');
    expect(page1Text).toContain('Doğruluk');
    expect(page1Text).toContain('%99.4');

    // Old replaced text and deleted DOI line are 100% ABSENT from PDF.js extracted text!
    expect(page1Text).not.toContain('ABSTRACT (ENGLISH)');
    expect(page1Text).not.toContain('10.1234/antpdf.2026.001');

    // Untouched Page 1 title & Page 2 content survive cleanly
    expect(page1Text).toContain('Ayşe Yılmaz');
    expect(page2Text.length).toBeGreaterThan(40);

    // 4. Verify 2nd-pass consecutive editing on the ALREADY-edited PDF!
    const task2 = getDocument({ data: new Uint8Array(result.bytes), disableAutoFetch: true, useSystemFonts: true });
    const doc2 = await task2.promise;
    const p1Pass2 = await doc2.getPage(1);
    const blocks2 = await extractEditablePdfBlocks(p1Pass2, 1);
    await task2.destroy();

    const updatedBlock = blocks2.find((b) => b.originalText.includes('GÜNCELLENMİŞ ÖZET'));
    expect(updatedBlock).toBeDefined();

    const pass2Result = await applyPdfContentEdits(result.bytes, {
      textBlocks: [
        {
          ...updatedBlock!,
          text: 'İKİNCİ TUR DÜZENLEME BAŞARILI',
          modified: true,
        },
      ],
      allowVisualFallback: false,
    });
    expect(pass2Result.trueStreamEdits).toBe(1);
    expect(pass2Result.fallbackEdits).toBe(0);

    const page1Pass2Text = await extractAllTextFromPdfPage(pass2Result.bytes, 1);
    expect(page1Pass2Text).toContain('İKİNCİ TUR DÜZENLEME BAŞARILI');
    expect(page1Pass2Text).not.toContain('GÜNCELLENMİŞ ÖZET');
  });
});

describe('Turkish UYAP Document Format (.udf) Full Read, Edit, Security & Multi-Format Export', () => {
  const LEGAL_PETITION_JSON: JSONContent = {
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
            text: 'Şükrü Çağlar — Türkçe harfler ğüşiöçĞÜŞİÖÇ ve CDATA güvenliği ]]> testi.',
            marks: [{ type: 'italic' }, { type: 'underline' }],
          },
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
              {
                type: 'tableCell',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bilirkişi Raporu — Öğünç' }] }],
              },
            ],
          },
        ],
      },
    ],
  };

  it('registers UYAP .udf adapter as implemented in the FormatRegistry', () => {
    registerExtendedFormatAdapters();
    const udf = formatRegistry.getById('udf');
    expect(udf).toBeDefined();
    expect(udf?.implemented).toBe(true);
    expect(udf?.extensions).toContain('.udf');
    expect(formatRegistry.detectFormat('dilekce.udf')?.id).toBe('udf');
  });

  it('exports valid UYAP format_id="1.8" .udf ZIP with exact startOffset/length and round-trips losslessly', async () => {
    const customPage: PageSetupConfig = {
      ...DEFAULT_PAGE_SETUP,
      orientation: 'landscape',
      marginTopMm: 22,
      marginBottomMm: 18,
      marginLeftMm: 25,
      marginRightMm: 20,
    };

    const udfBytes = await exportEditorToUdf(LEGAL_PETITION_JSON, customPage);
    expect(udfBytes.byteLength).toBeGreaterThan(200);

    // Inspect raw content.xml inside the generated UYAP .udf ZIP
    const zip = await JSZip.loadAsync(udfBytes);
    const xmlStr = await zip.file('content.xml')!.async('string');
    expect(xmlStr).toContain('format_id="1.8"');
    expect(xmlStr).toContain('<![CDATA[');
    expect(xmlStr).toContain('startOffset="0"');
    expect(xmlStr).toContain('Alignment="1"'); // center
    expect(xmlStr).toContain('Alignment="3"'); // justify
    expect(xmlStr).toContain('columnCount="2"');

    // Re-import via importUdfEditable and verify lossless Turkish & structural fidelity
    const imported = await importUdfEditable(udfBytes);
    expect(imported.formatId).toBe('1.8');
    expect(imported.hasElectronicSignature).toBe(false);
    expect(imported.pageSetup.orientation).toBe('landscape');
    expect(imported.pageSetup.marginLeftMm).toBe(25);
    expect(imported.plainText).toContain('İSTANBUL ASLİYE HUKUK MAHKEMESİ');
    expect(imported.plainText).toContain('ğüşiöçĞÜŞİÖÇ');
    expect(imported.plainText).toContain(']]>');
    expect(imported.html).toContain('<table>');
    expect(imported.html).toContain('Bilirkişi Raporu — Öğünç');
    expect(imported.html).toContain('<strong>');
    expect(imported.html).toContain('<em>');
    expect(imported.html).toContain('<u>');
    expect(imported.html).toContain('text-align: center');
    expect(imported.html).toContain('text-align: justify');
  });

  it('detects UYAP e-İmza (sign.sgn), preserves colspan/images, and neutralizes XSS in untrusted .udf', async () => {
    const textPayload = 'Mahkeme Kararı <script>alert(1)</script>\nTablo Başlığı\n';
    const len1 = 'Mahkeme Kararı <script>alert(1)</script>'.length;
    const off2 = 'Mahkeme Kararı <script>alert(1)</script>\n'.length;
    const len2 = 'Tablo Başlığı'.length;

    const craftedXml = `<?xml version="1.0" encoding="UTF-8"?>
<template format_id="1.8">
  <content><![CDATA[${textPayload}]]></content>
  <properties><pageFormat leftMargin="70.87" rightMargin="70.87" topMargin="56.69" bottomMargin="56.69" paperOrientation="1" /></properties>
  <elements resolver="hvl-default">
    <paragraph Alignment="1">
      <content startOffset="0" length="${len1}" bold="true" foreground="-16776961" />
      <image imageData="${TINY_PNG_BASE64}" />
    </paragraph>
    <table columnCount="2" columnSpans="240,240" border="borderCell">
      <row>
        <cell colspan="2">
          <paragraph Alignment="0"><content startOffset="${off2}" length="${len2}" /></paragraph>
        </cell>
      </row>
    </table>
  </elements>
</template>`;

    const zip = new JSZip();
    zip.file('content.xml', craftedXml);
    zip.file('sign.sgn', new Uint8Array([0x30, 0x82, 0x01, 0x0a]));
    const udfBytes = await zip.generateAsync({ type: 'uint8array' });

    const parsed = await importUdfEditable(udfBytes);
    expect(parsed.hasElectronicSignature).toBe(true);
    expect(parsed.warnings.length).toBeGreaterThan(0);
    expect(parsed.html).toContain('colspan="2"');
    expect(parsed.html).toContain('data:image/png;base64,');
    expect(parsed.html).toContain('Mahkeme Kararı');
    // Raw script tag must NEVER appear unescaped!
    expect(parsed.html.toLowerCase()).not.toContain('<script>');
  });

  it('rejects malicious .udf ZIP path traversal payloads via ZipGuard', async () => {
    const evilZip = new JSZip();
    evilZip.file('../../evil.xml', '<p>hack</p>');
    evilZip.file('content.xml', '<template format_id="1.8"><content><![CDATA[ok]]></content></template>');
    const evilBytes = await evilZip.generateAsync({ type: 'uint8array' });

    await expect(importUdfEditable(evilBytes)).rejects.toThrow(/traversal|path/i);
  });

  it('supports editing a UYAP .udf document and exporting it seamlessly to DOCX, Unicode PDF, and local folder search', async () => {
    const udfBytes = await exportEditorToUdf(LEGAL_PETITION_JSON);
    const parsed = await importUdfEditable(udfBytes);
    expect(parsed.plainText).toContain('İSTANBUL ASLİYE HUKUK MAHKEMESİ');

    // Cross-export to DOCX & Unicode PDF
    const { bytes: docxBytes } = await exportEditorToDocx(LEGAL_PETITION_JSON, 'Dilekce');
    const docxZip = await JSZip.loadAsync(docxBytes);
    const docXml = await docxZip.file('word/document.xml')!.async('string');
    expect(docXml).toContain('İSTANBUL ASLİYE HUKUK MAHKEMESİ');

    const pdfBytes = await exportEditorToUnicodePdf(LEGAL_PETITION_JSON, 'Dilekce');
    const pdfDoc = await PDFDocument.load(pdfBytes);
    expect(pdfDoc.getPageCount()).toBeGreaterThanOrEqual(1);

    // Local Multi-Folder Search Indexer supports .udf files cleanly
    const fakeFile = {
      name: 'mahkeme-dilekcesi.udf',
      size: udfBytes.byteLength,
      lastModified: Date.now(),
      webkitRelativePath: 'uyap/mahkeme-dilekcesi.udf',
      arrayBuffer: async () => udfBytes.buffer.slice(udfBytes.byteOffset, udfBytes.byteOffset + udfBytes.byteLength),
      text: async () => '',
    } as unknown as File;

    const indexed = await indexSingleLocalFile(fakeFile, 'ws-1', 'uyap');
    expect(indexed).not.toBeNull();
    expect(indexed?.formatId).toBe('udf');

    const hits = searchIndexedDocuments([indexed!], { query: 'bilirkişi', turkishAware: true });
    expect(hits.length).toBe(1);
    expect(hits[0].doc.fileName).toBe('mahkeme-dilekcesi.udf');
  });
});
