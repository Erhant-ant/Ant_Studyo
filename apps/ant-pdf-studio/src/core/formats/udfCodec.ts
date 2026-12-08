import JSZip from 'jszip';
import type { JSONContent } from '@tiptap/core';
import { loadAndAuditZip } from '../security/zipGuard';
import { sanitizeHtmlToString } from '../security/htmlSanitizer';
import { DEFAULT_PAGE_SETUP, type PageSetupConfig } from '../storage/types';

export interface ParsedUdfDocument {
  html: string;
  plainText: string;
  pageSetup: PageSetupConfig;
  formatId: string;
  hasElectronicSignature: boolean;
  warnings: string[];
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXmlAttr(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function javaColorIntToHex(raw: string | null): string | null {
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  // Java java.awt.Color signed 32-bit ARGB -> #RRGGBB
  const rgb24 = num & 0xffffff;
  const hex = `#${rgb24.toString(16).padStart(6, '0')}`;
  // Skip default pure black so dark-mode editor stays readable
  return hex.toLowerCase() === '#000000' ? null : hex;
}

function hexToJavaColorInt(hex: string | undefined): number | null {
  if (!hex) return null;
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const rgb24 = parseInt(m[1], 16);
  // 0xFF000000 | rgb24 as signed 32-bit Java int
  return (0xff000000 | rgb24) | 0;
}

function udfAlignmentToCss(alignAttr: string | null): string | null {
  switch (alignAttr) {
    case '1':
      return 'center';
    case '2':
      return 'right';
    case '3':
      return 'justify';
    case '0':
      return 'left';
    default:
      return null;
  }
}

function cssAlignmentToUdf(align: unknown): '0' | '1' | '2' | '3' {
  switch (align) {
    case 'center':
      return '1';
    case 'right':
      return '2';
    case 'justify':
      return '3';
    default:
      return '0';
  }
}

function isSafeRasterBase64(b64: string): 'image/png' | 'image/jpeg' | 'image/gif' | null {
  const clean = b64.replace(/\s+/g, '');
  if (!clean || clean.length > 8 * 1024 * 1024) return null;
  if (clean.startsWith('iVBORw0KGgo')) return 'image/png';
  if (clean.startsWith('/9j/')) return 'image/jpeg';
  if (clean.startsWith('R0lGOD')) return 'image/gif';
  return null;
}

/**
 * Safely opens and parses a Turkish Ministry of Justice UYAP Document Format (`.udf`) archive.
 * - Audits the ZIP archive against Zip Bombs & Path Traversal before reading.
 * - Detects UYAP e-İmza / CAdES (`sign.sgn`) and alerts the user transparently.
 * - Reconstructs full Turkish paragraphs, alignments, styles (bold/italic/underline/size/color),
 *   headers/footers, safe raster images, and tables (with colspan/rowspan) via exact `startOffset`/`length`.
 */
export async function importUdfEditable(data: ArrayBuffer | Uint8Array): Promise<ParsedUdfDocument> {
  const { zip } = await loadAndAuditZip(data);
  const contentFile = zip.file('content.xml');
  if (!contentFile) {
    throw new Error('Geçersiz UYAP UDF dosyası: arşiv içinde content.xml bulunamadı.');
  }

  const hasElectronicSignature = Boolean(
    zip.file('sign.sgn') || Object.keys(zip.files).some((f) => f.toLowerCase().endsWith('.sgn')),
  );
  const warnings: string[] = [];
  if (hasElectronicSignature) {
    warnings.push(
      'Bu UYAP .udf dosyası elektronik imza (sign.sgn) içeriyor. Değişiklik yapıp kaydettiğinizde imzasız yeni bir kopya oluşur; resmi kullanım için UYAP / e-İmza ile yeniden imzalanmalıdır.',
    );
  }

  const xmlText = await contentFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const parseErr = xmlDoc.querySelector('parsererror');
  if (parseErr) {
    throw new Error('UYAP UDF content.xml ayrıştırılamadı (bozuk XML yapısı).');
  }

  const templateEl = xmlDoc.documentElement;
  const formatId = templateEl.getAttribute('format_id') || '1.8';

  // 1. Extract master character buffer from direct child <content> of <template>
  let rawBuffer = '';
  for (const child of Array.from(templateEl.children)) {
    if (child.tagName.toLowerCase() === 'content') {
      rawBuffer = child.textContent ?? '';
      break;
    }
  }

  // 2. Read pageFormat margins & orientation
  const pageSetup: PageSetupConfig = { ...DEFAULT_PAGE_SETUP };
  const pageFormatEl = xmlDoc.querySelector('properties > pageFormat');
  if (pageFormatEl) {
    const ptToMm = (val: string | null, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 ? Math.round(n / 2.83465) : fallback;
    };
    pageSetup.marginLeftMm = ptToMm(pageFormatEl.getAttribute('leftMargin'), pageSetup.marginLeftMm);
    pageSetup.marginRightMm = ptToMm(pageFormatEl.getAttribute('rightMargin'), pageSetup.marginRightMm);
    pageSetup.marginTopMm = ptToMm(pageFormatEl.getAttribute('topMargin'), pageSetup.marginTopMm);
    pageSetup.marginBottomMm = ptToMm(pageFormatEl.getAttribute('bottomMargin'), pageSetup.marginBottomMm);
    const orient = pageFormatEl.getAttribute('paperOrientation');
    if (orient === '0' || orient?.toLowerCase() === 'landscape') {
      pageSetup.orientation = 'landscape';
    }
  }

  const sliceSpanText = (el: Element): string => {
    const startAttr = el.getAttribute('startOffset');
    const lenAttr = el.getAttribute('length');
    if (startAttr !== null && lenAttr !== null) {
      const start = Number(startAttr);
      const length = Number(lenAttr);
      if (Number.isInteger(start) && Number.isInteger(length) && start >= 0 && length > 0) {
        return rawBuffer.slice(start, start + length);
      }
    }
    // Fallback for simplified UDF files embedding inline text inside <content>
    return el.textContent ?? '';
  };

  const renderInlineRun = (node: Element): string => {
    const tag = node.tagName.toLowerCase();
    if (tag === 'image') {
      const imgData = node.getAttribute('imageData') || '';
      const mime = isSafeRasterBase64(imgData);
      if (mime) {
        const cleanB64 = imgData.replace(/\s+/g, '');
        return `<img src="data:${mime};base64,${cleanB64}" alt="UYAP Image" />`;
      }
      return '';
    }
    if (tag === 'tab') {
      return '&emsp;';
    }
    if (tag === 'space') {
      const txt = sliceSpanText(node);
      return txt ? escapeHtml(txt) : ' ';
    }

    let text = sliceSpanText(node);
    // Strip trailing paragraph newline stored at end of UYAP paragraph offsets
    text = text.replace(/\r?\n$/, '');
    if (!text) return '';

    let html = escapeHtml(text).replace(/\r?\n/g, '<br/>');
    const isBold = node.getAttribute('bold') === 'true';
    const isItalic = node.getAttribute('italic') === 'true';
    const isUnderline = node.getAttribute('underline') === 'true';
    const isStrike = node.getAttribute('strikethrough') === 'true';
    const colorHex = javaColorIntToHex(node.getAttribute('foreground'));
    const sizeAttr = Number(node.getAttribute('size'));

    const styles: string[] = [];
    if (colorHex) styles.push(`color: ${colorHex}`);
    if (Number.isFinite(sizeAttr) && sizeAttr >= 6 && sizeAttr <= 72) {
      styles.push(`font-size: ${sizeAttr}pt`);
    }
    if (styles.length > 0) {
      html = `<span style="${styles.join('; ')}">${html}</span>`;
    }
    if (isUnderline) html = `<u>${html}</u>`;
    if (isStrike) html = `<s>${html}</s>`;
    if (isItalic) html = `<em>${html}</em>`;
    if (isBold) html = `<strong>${html}</strong>`;
    return html;
  };

  const renderParagraph = (pEl: Element): string => {
    const alignCss = udfAlignmentToCss(pEl.getAttribute('Alignment'));
    const childrenHtml = Array.from(pEl.children).map(renderInlineRun).join('');
    const styleAttr = alignCss ? ` style="text-align: ${alignCss}"` : '';
    return `<p${styleAttr}>${childrenHtml || '<br/>'}</p>`;
  };

  const renderTable = (tableEl: Element): string => {
    const rowHtmls: string[] = [];
    for (const rowEl of Array.from(tableEl.children)) {
      if (rowEl.tagName.toLowerCase() !== 'row') continue;
      const cellHtmls: string[] = [];
      for (const cellEl of Array.from(rowEl.children)) {
        if (cellEl.tagName.toLowerCase() !== 'cell') continue;
        const colspan = Number(cellEl.getAttribute('colspan') || cellEl.getAttribute('colSpan') || '1');
        const rowspan = Number(cellEl.getAttribute('rowspan') || cellEl.getAttribute('rowSpan') || '1');
        const attrs = [
          colspan > 1 ? ` colspan="${colspan}"` : '',
          rowspan > 1 ? ` rowspan="${rowspan}"` : '',
        ].join('');
        const inner = Array.from(cellEl.children)
          .map((child) => {
            const t = child.tagName.toLowerCase();
            if (t === 'paragraph') return renderParagraph(child);
            if (t === 'table') return renderTable(child);
            return '';
          })
          .join('');
        cellHtmls.push(`<td${attrs}>${inner || '<p></p>'}</td>`);
      }
      if (cellHtmls.length > 0) {
        rowHtmls.push(`<tr>${cellHtmls.join('')}</tr>`);
      }
    }
    return rowHtmls.length > 0 ? `<table><tbody>${rowHtmls.join('')}</tbody></table>` : '';
  };

  const renderElementsContainer = (container: Element): string[] => {
    const parts: string[] = [];
    for (const child of Array.from(container.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'paragraph') {
        parts.push(renderParagraph(child));
      } else if (tag === 'table') {
        parts.push(renderTable(child));
      } else if (tag === 'header' || tag === 'footer') {
        parts.push(...renderElementsContainer(child));
      }
    }
    return parts;
  };

  const elementsEl = xmlDoc.querySelector('elements');
  let htmlParts = elementsEl ? renderElementsContainer(elementsEl) : [];

  // Graceful fallback if UDF file has only raw CDATA text without <elements>
  if (htmlParts.length === 0 && rawBuffer.trim()) {
    htmlParts = rawBuffer
      .split(/\r?\n/)
      .map((line) => `<p>${escapeHtml(line) || '<br/>'}</p>`);
  }

  const safeHtml = sanitizeHtmlToString(htmlParts.join('\n') || '<p></p>');
  const plainText = rawBuffer.trim()
    ? rawBuffer.trim()
    : safeHtml
        .replace(/<\/(p|tr|h[1-6]|li)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .trim();

  return {
    html: safeHtml,
    plainText,
    pageSetup,
    formatId,
    hasElectronicSignature,
    warnings,
  };
}

interface UdfRunSpec {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  size?: number;
  colorHex?: string;
}

function extractStyledRunsFromInline(nodes: JSONContent[] | undefined, defaultBold = false, defaultSize?: number): UdfRunSpec[] {
  const runs: UdfRunSpec[] = [];
  for (const node of nodes ?? []) {
    if (node.type === 'hardBreak') {
      runs.push({ text: '\n' });
      continue;
    }
    if (node.type === 'text' && node.text) {
      let bold = defaultBold;
      let italic = false;
      let underline = false;
      let strike = false;
      let colorHex: string | undefined;
      let size = defaultSize;

      for (const mark of node.marks ?? []) {
        if (mark.type === 'bold') bold = true;
        else if (mark.type === 'italic') italic = true;
        else if (mark.type === 'underline') underline = true;
        else if (mark.type === 'strike') strike = true;
        else if (mark.type === 'textStyle') {
          if (typeof mark.attrs?.color === 'string') colorHex = mark.attrs.color;
          if (typeof mark.attrs?.fontSize === 'string') {
            const parsed = parseFloat(mark.attrs.fontSize);
            if (Number.isFinite(parsed) && parsed >= 6 && parsed <= 72) size = parsed;
          }
        }
      }
      runs.push({ text: node.text, bold, italic, underline, strike, size, colorHex });
    } else if (node.content) {
      runs.push(...extractStyledRunsFromInline(node.content, defaultBold, defaultSize));
    }
  }
  return runs;
}

/**
 * Exports Tiptap/ProseMirror Working Editor JSON into a genuine, UYAP Doküman Editörü-compatible
 * `.udf` ZIP archive (`format_id="1.8"`) with exact UTF-16 `startOffset` and `length` offsets,
 * Turkish Unicode preservation, styles, alignments, and full table structures.
 */
export async function exportEditorToUdf(
  docJson: JSONContent,
  pageSetup: PageSetupConfig = DEFAULT_PAGE_SETUP,
): Promise<Uint8Array> {
  let cdataBuffer = '';
  const elementsXml: string[] = [];

  const appendParagraphXml = (
    runs: UdfRunSpec[],
    align: '0' | '1' | '2' | '3' = '0',
    indent = '    ',
  ): string => {
    const innerSpans: string[] = [];
    const effectiveRuns = runs.length > 0 ? runs : [{ text: '' }];

    for (const run of effectiveRuns) {
      if (!run.text) continue;
      const startOffset = cdataBuffer.length;
      cdataBuffer += run.text;
      const length = run.text.length;

      const attrs: string[] = [
        `Alignment="${align}"`,
        'resolver="hvl-default"',
        'family="Times New Roman"',
        `size="${Math.round(run.size ?? 12)}"`,
      ];
      if (run.bold) attrs.push('bold="true"');
      if (run.italic) attrs.push('italic="true"');
      if (run.underline) attrs.push('underline="true"');
      if (run.strike) attrs.push('strikethrough="true"');
      const javaCol = hexToJavaColorInt(run.colorHex);
      if (javaCol !== null) attrs.push(`foreground="${javaCol}"`);
      attrs.push(`startOffset="${startOffset}"`, `length="${length}"`);

      innerSpans.push(`${indent}  <content ${attrs.join(' ')} />`);
    }

    // UYAP paragraphs terminate with a single '\n' character tracked in CDATA offsets
    const nlOffset = cdataBuffer.length;
    cdataBuffer += '\n';
    if (innerSpans.length === 0) {
      innerSpans.push(
        `${indent}  <content Alignment="${align}" resolver="hvl-default" family="Times New Roman" size="12" startOffset="${nlOffset}" length="1" />`,
      );
    } else {
      innerSpans.push(
        `${indent}  <content Alignment="${align}" resolver="hvl-default" family="Times New Roman" size="12" startOffset="${nlOffset}" length="1" />`,
      );
    }

    return `${indent}<paragraph Alignment="${align}" resolver="hvl-default">\n${innerSpans.join('\n')}\n${indent}</paragraph>`;
  };

  for (const node of docJson.content ?? []) {
    const align = cssAlignmentToUdf(node.attrs?.textAlign);

    if (node.type === 'heading') {
      const level = Number(node.attrs?.level ?? 1);
      const sz = level === 1 ? 16 : level === 2 ? 14 : 12;
      const runs = extractStyledRunsFromInline(node.content, true, sz);
      elementsXml.push(appendParagraphXml(runs, align));
    } else if (node.type === 'paragraph') {
      const runs = extractStyledRunsFromInline(node.content);
      elementsXml.push(appendParagraphXml(runs, align));
    } else if (node.type === 'blockquote') {
      const runs = extractStyledRunsFromInline(node.content);
      runs.forEach((r) => {
        r.italic = true;
      });
      elementsXml.push(appendParagraphXml(runs, align));
    } else if (node.type === 'sourceQuote') {
      const quote = String(node.attrs?.quoteText ?? '');
      const cit = String(node.attrs?.citationLabel ?? node.attrs?.sourceDocName ?? '');
      if (quote) elementsXml.push(appendParagraphXml([{ text: `"${quote}"`, italic: true }], '0'));
      if (cit) elementsXml.push(appendParagraphXml([{ text: `— ${cit}`, bold: true, size: 10 }], '0'));
    } else if (node.type === 'bulletList' || node.type === 'orderedList') {
      (node.content ?? []).forEach((li, idx) => {
        const prefix = node.type === 'orderedList' ? `${idx + 1}. ` : '• ';
        const runs = [{ text: prefix }, ...extractStyledRunsFromInline(li.content)];
        elementsXml.push(appendParagraphXml(runs, '0'));
      });
    } else if (node.type === 'table') {
      const trNodes = node.content ?? [];
      const colCount = Math.max(1, ...trNodes.map((tr) => (tr.content ?? []).length));
      const colWidth = Math.max(40, Math.floor(480 / colCount));
      const colSpans = Array.from({ length: colCount }, () => String(colWidth)).join(',');

      const rowsXml: string[] = [];
      for (const tr of trNodes) {
        const cellsXml: string[] = [];
        for (const tc of tr.content ?? []) {
          const isHeader = tc.type === 'tableHeader';
          const cellRuns = extractStyledRunsFromInline(tc.content, isHeader, 11);
          const pXml = appendParagraphXml(cellRuns, '0', '          ');
          cellsXml.push(`        <cell>\n${pXml}\n        </cell>`);
        }
        rowsXml.push(`      <row rowName="row">\n${cellsXml.join('\n')}\n      </row>`);
      }

      elementsXml.push(
        `    <table tableName="Tablo" columnCount="${colCount}" columnSpans="${escapeXmlAttr(colSpans)}" border="borderCell" borderColor="-16777216" borderWidth="1.0">\n${rowsXml.join('\n')}\n    </table>`,
      );
    }
  }

  if (elementsXml.length === 0) {
    elementsXml.push(appendParagraphXml([{ text: '' }], '0'));
  }

  // Safely escape any accidental ']]>' inside user text so XML CDATA never breaks
  const safeCdata = cdataBuffer.replace(/\]\]>/g, ']]]]><![CDATA[>');
  const mmToPt = (mm: number) => (Math.max(5, mm) * 2.83465).toFixed(2);
  const paperOrientation = pageSetup.orientation === 'landscape' ? '0' : '1';

  const contentXml = `<?xml version="1.0" encoding="UTF-8" ?>
<template format_id="1.8">
  <content><![CDATA[${safeCdata}]]></content>
  <properties>
    <pageFormat mediaSizeName="1" leftMargin="${mmToPt(pageSetup.marginLeftMm)}" rightMargin="${mmToPt(pageSetup.marginRightMm)}" topMargin="${mmToPt(pageSetup.marginTopMm)}" bottomMargin="${mmToPt(pageSetup.marginBottomMm)}" paperOrientation="${paperOrientation}" headerFOffset="20.0" footerFOffset="20.0" />
  </properties>
  <elements resolver="hvl-default">
${elementsXml.join('\n')}
  </elements>
  <styles>
    <style name="default" description="Geçerli" family="Times New Roman" size="12" />
    <style name="hvl-default" description="Gövde" family="Times New Roman" size="12" />
  </styles>
</template>
`;

  const zip = new JSZip();
  zip.file('content.xml', contentXml);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
