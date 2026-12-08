import JSZip from 'jszip';
import type { JSONContent } from '@tiptap/core';
import { BRAND } from '../../config/brand';
import { auditAndExtractZipEntries } from '../security/zipGuard';
import { sanitizeHtmlToString } from '../security/htmlSanitizer';
import { formatRegistry } from './registry';

function escapeXml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function extractNodeText(node: JSONContent | undefined): string {
  if (!node) return '';
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'sourceQuote') {
    const q = String(node.attrs?.quoteText ?? '');
    const c = String(node.attrs?.citationLabel ?? '');
    return c ? `"${q}" ${c}` : q;
  }
  return (node.content ?? []).map(extractNodeText).join('');
}

/**
 * Exports Tiptap/ProseMirror JSON to a genuine OpenDocument Text (.odt) archive
 * compatible with LibreOffice Writer and Microsoft Word.
 */
export async function exportEditorToOdt(docJson: JSONContent, title: string): Promise<Uint8Array> {
  const zip = new JSZip();

  // ODF spec requires mimetype to be uncompressed (STORE)
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });

  zip.file(
    'META-INF/manifest.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`,
  );

  zip.file(
    'meta.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${escapeXml(title)}</dc:title>
    <meta:generator>${escapeXml(`${BRAND.name} ${BRAND.version}`)}</meta:generator>
  </office:meta>
</office:document-meta>`,
  );

  zip.file(
    'styles.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:styles>
    <style:style style:name="Standard" style:family="paragraph">
      <style:text-properties fo:font-size="11pt" style:font-name="Liberation Sans"/>
    </style:style>
    <style:style style:name="Heading_20_1" style:family="paragraph">
      <style:text-properties fo:font-size="18pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Heading_20_2" style:family="paragraph">
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Quote" style:family="paragraph">
      <style:paragraph-properties fo:margin-left="10mm"/>
      <style:text-properties fo:font-style="italic"/>
    </style:style>
  </office:styles>
</office:document-styles>`,
  );

  const bodyParts: string[] = [];
  let tableCount = 0;

  for (const node of docJson.content ?? []) {
    if (node.type === 'heading') {
      const level = Math.max(1, Math.min(6, Number(node.attrs?.level ?? 1)));
      bodyParts.push(
        `<text:h text:style-name="Heading_20_${Math.min(2, level)}" text:outline-level="${level}">${escapeXml(extractNodeText(node))}</text:h>`,
      );
    } else if (node.type === 'paragraph') {
      bodyParts.push(`<text:p text:style-name="Standard">${escapeXml(extractNodeText(node))}</text:p>`);
    } else if (node.type === 'blockquote') {
      bodyParts.push(`<text:p text:style-name="Quote">${escapeXml(extractNodeText(node))}</text:p>`);
    } else if (node.type === 'sourceQuote') {
      const quote = String(node.attrs?.quoteText ?? '');
      const cit = String(node.attrs?.citationLabel ?? node.attrs?.sourceDocName ?? '');
      bodyParts.push(`<text:p text:style-name="Quote">${escapeXml(quote)}</text:p>`);
      if (cit) {
        bodyParts.push(`<text:p text:style-name="Standard">— ${escapeXml(cit)}</text:p>`);
      }
    } else if (node.type === 'bulletList' || node.type === 'orderedList') {
      const items = (node.content ?? [])
        .map((li) => `<text:list-item><text:p text:style-name="Standard">${escapeXml(extractNodeText(li))}</text:p></text:list-item>`)
        .join('');
      bodyParts.push(`<text:list>${items}</text:list>`);
    } else if (node.type === 'table') {
      tableCount++;
      const rows = (node.content ?? []).map((tr) => {
        const cells = (tr.content ?? [])
          .map(
            (tc) =>
              `<table:table-cell office:value-type="string"><text:p text:style-name="Standard">${escapeXml(extractNodeText(tc))}</text:p></table:table-cell>`,
          )
          .join('');
        return `<table:table-row>${cells}</table:table-row>`;
      });
      const colCount = Math.max(1, (node.content?.[0]?.content ?? []).length);
      const cols = `<table:table-column table:number-columns-repeated="${colCount}"/>`;
      bodyParts.push(`<table:table table:name="Table${tableCount}">${cols}${rows.join('')}</table:table>`);
    }
  }

  zip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" office:version="1.2">
  <office:body>
    <office:text>
      ${bodyParts.join('\n      ')}
    </office:text>
  </office:body>
</office:document-content>`,
  );

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/**
 * Safely imports an OpenDocument Text (.odt) file after Zip Bomb & Path Traversal auditing.
 */
export async function importOdtEditable(
  data: ArrayBuffer | Uint8Array,
): Promise<{ html: string; plainText: string; warnings: string[] }> {
  const { entries } = await auditAndExtractZipEntries(data, { exactNames: ['content.xml'] });
  const contentBytes = entries.get('content.xml');
  if (!contentBytes) {
    throw new Error('Invalid ODT package: missing content.xml');
  }
  const xml = new TextDecoder('utf-8').decode(contentBytes);
  const warnings: string[] = [];

  if (/<draw:frame\b|<draw:custom-shape\b/.test(xml)) {
    warnings.push('ODT drawing frames/shapes detected; complex vector shapes are simplified.');
  }

  // Parse XML blocks deterministically into clean HTML
  const htmlParts: string[] = [];
  const plainParts: string[] = [];

  const blockRe = /<(text:h|text:p|table:table)\b([^>]*)>([\s\S]*?)<\/\1>/g;
  const decodeXml = (s: string) =>
    s
      .replace(/<text:s\s*\/>/g, ' ')
      .replace(/<text:tab\s*\/>/g, '\t')
      .replace(/<text:line-break\s*\/>/g, '<br/>')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');

  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(xml)) !== null) {
    const [, tag, attrs, inner] = match;
    if (tag === 'text:h') {
      const lvlMatch = attrs.match(/text:outline-level="(\d+)"/);
      const level = Math.max(1, Math.min(6, Number(lvlMatch?.[1] ?? 1)));
      const text = decodeXml(inner).trim();
      if (text) {
        htmlParts.push(`<h${level}>${escapeXml(text)}</h${level}>`);
        plainParts.push(text);
      }
    } else if (tag === 'text:p') {
      const text = decodeXml(inner).trim();
      if (text) {
        htmlParts.push(`<p>${escapeXml(text)}</p>`);
        plainParts.push(text);
      }
    } else if (tag === 'table:table') {
      const rows: string[] = [];
      const rowRe = /<table:table-row\b[^>]*>([\s\S]*?)<\/table:table-row>/g;
      let rm: RegExpExecArray | null;
      while ((rm = rowRe.exec(inner)) !== null) {
        const cells: string[] = [];
        const cellRe = /<table:table-cell\b[^>]*>([\s\S]*?)<\/table:table-cell>/g;
        let cm: RegExpExecArray | null;
        while ((cm = cellRe.exec(rm[1])) !== null) {
          const ct = decodeXml(cm[1]).trim();
          cells.push(`<td>${escapeXml(ct)}</td>`);
        }
        if (cells.length > 0) rows.push(`<tr>${cells.join('')}</tr>`);
      }
      if (rows.length > 0) {
        htmlParts.push(`<table><tbody>${rows.join('')}</tbody></table>`);
        plainParts.push(decodeXml(inner).replace(/\s+/g, ' ').trim());
      }
    }
  }

  return {
    html: sanitizeHtmlToString(htmlParts.join('\n') || '<p></p>'),
    plainText: plainParts.join('\n\n'),
    warnings,
  };
}

/**
 * Exports Tiptap/ProseMirror JSON to Unicode-safe RTF (.rtf) supporting full Turkish ğüşiöçĞÜŞİÖÇ.
 */
export function exportEditorToRtf(docJson: JSONContent, title: string): string {
  const rtfEscape = (input: string): string => {
    let out = '';
    for (const ch of input) {
      const code = ch.charCodeAt(0);
      if (ch === '\\' || ch === '{' || ch === '}') {
        out += `\\${ch}`;
      } else if (ch === '\n') {
        out += '\\line ';
      } else if (code < 128) {
        out += ch;
      } else {
        // Signed 16-bit Unicode escape required by RTF 1.9 spec
        const signed = code > 32767 ? code - 65536 : code;
        out += `\\u${signed}?`;
      }
    }
    return out;
  };

  const parts: string[] = [
    '{\\rtf1\\ansi\\ansicpg1254\\deff0{\\fonttbl{\\f0\\fnil\\fcharset162 Segoe UI;}}',
    `{\\info{\\title ${rtfEscape(title)}}{\\author ${rtfEscape(BRAND.name)}}}`,
    '\\viewkind4\\uc1\\pard\\f0\\fs22 ',
  ];

  for (const node of docJson.content ?? []) {
    if (node.type === 'heading') {
      const level = Number(node.attrs?.level ?? 1);
      const fs = level === 1 ? 34 : level === 2 ? 28 : 24;
      parts.push(`\\pard\\sb200\\sa120\\b\\fs${fs} ${rtfEscape(extractNodeText(node))}\\b0\\fs22\\par`);
    } else if (node.type === 'paragraph') {
      parts.push(`\\pard\\sa120 ${rtfEscape(extractNodeText(node))}\\par`);
    } else if (node.type === 'blockquote' || node.type === 'sourceQuote') {
      const txt =
        node.type === 'sourceQuote'
          ? `${String(node.attrs?.quoteText ?? '')}\n— ${String(node.attrs?.citationLabel ?? node.attrs?.sourceDocName ?? '')}`
          : extractNodeText(node);
      parts.push(`\\pard\\li540\\sa140\\i ${rtfEscape(txt)}\\i0\\par`);
    } else if (node.type === 'bulletList' || node.type === 'orderedList') {
      (node.content ?? []).forEach((li, idx) => {
        const prefix = node.type === 'orderedList' ? `${idx + 1}. ` : '\\bullet  ';
        parts.push(`\\pard\\li360\\sa80 ${prefix}${rtfEscape(extractNodeText(li))}\\par`);
      });
    } else if (node.type === 'table') {
      for (const tr of node.content ?? []) {
        const cells = (tr.content ?? []).map((tc) => extractNodeText(tc).trim()).join('  |  ');
        parts.push(`\\pard\\sa80 ${rtfEscape(cells)}\\par`);
      }
    }
  }

  parts.push('}');
  return parts.join('\n');
}

export interface ParsedEpubDocument {
  title: string;
  author: string;
  chapters: Array<{ id: string; title: string; html: string; plainText: string }>;
  combinedHtml: string;
  combinedText: string;
}

/**
 * Safely opens a DRM-free EPUB (.epub) e-book after Zip Bomb & Path Traversal auditing.
 * Sanitizes all XHTML chapters before rendering so untrusted scripts cannot run.
 */
export async function importEpubReadable(data: ArrayBuffer | Uint8Array): Promise<ParsedEpubDocument> {
  const { entries } = await auditAndExtractZipEntries(data, {
    exactNames: ['META-INF/container.xml'],
    suffixes: ['.opf', '.xhtml', '.html', '.htm', '.xml'],
  });
  const utf8 = new TextDecoder('utf-8');
  const containerBytes = entries.get('META-INF/container.xml');
  if (!containerBytes) {
    throw new Error('Invalid EPUB package: missing META-INF/container.xml');
  }
  const containerXml = utf8.decode(containerBytes);
  const opfMatch = containerXml.match(/full-path="([^"]+)"/);
  if (!opfMatch) {
    throw new Error('Invalid EPUB container: missing rootfile path');
  }
  const opfPath = opfMatch[1];
  const opfBytes = entries.get(opfPath);
  if (!opfBytes) {
    throw new Error(`Invalid EPUB: missing OPF manifest at ${opfPath}`);
  }
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const opfXml = utf8.decode(opfBytes);

  const title = (opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i)?.[1] ?? 'EPUB Document').trim();
  const author = (opfXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i)?.[1] ?? '').trim();

  // Map manifest id -> href
  const idToHref = new Map<string, string>();
  const itemRe = /<item\b([^>]+)\/?>/gi;
  let im: RegExpExecArray | null;
  while ((im = itemRe.exec(opfXml)) !== null) {
    const id = im[1].match(/id="([^"]+)"/)?.[1];
    const href = im[1].match(/href="([^"]+)"/)?.[1];
    if (id && href) idToHref.set(id, href);
  }

  // Spine order
  const spineIds: string[] = [];
  const itemrefRe = /<itemref\b[^>]*idref="([^"]+)"/gi;
  let sm: RegExpExecArray | null;
  while ((sm = itemrefRe.exec(opfXml)) !== null) {
    spineIds.push(sm[1]);
  }

  const chapters: ParsedEpubDocument['chapters'] = [];
  for (let i = 0; i < spineIds.length; i++) {
    const id = spineIds[i];
    const href = idToHref.get(id);
    if (!href) continue;
    const chapterPath = `${opfDir}${decodeURIComponent(href)}`.replace(/^\//, '');
    const entryBytes = entries.get(chapterPath);
    if (!entryBytes) continue;
    const rawXhtml = utf8.decode(entryBytes);
    const bodyMatch = rawXhtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const bodyHtml = sanitizeHtmlToString(bodyMatch ? bodyMatch[1] : rawXhtml);
    const plainText = bodyHtml.replace(/<\/(p|h[1-6]|li|div|blockquote)>/gi, '\n').replace(/<[^>]+>/g, '').trim();
    const chTitle = (rawXhtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? `Chapter ${i + 1}`).trim();
    chapters.push({ id, title: chTitle, html: bodyHtml, plainText });
  }

  return {
    title,
    author,
    chapters,
    combinedHtml: chapters.map((c) => `<section>${c.html}</section>`).join('\n<hr/>\n'),
    combinedText: chapters.map((c) => c.plainText).join('\n\n'),
  };
}

/**
 * Exports a Working Editor document to a standards-compliant EPUB 3 (.epub) e-book.
 */
export async function exportEditorToEpub(
  bodyHtml: string,
  title: string,
  lang = 'tr',
): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );

  const safeBody = sanitizeHtmlToString(bodyHtml)
    .replace(/<br>/gi, '<br/>')
    .replace(/<hr>/gi, '<hr/>');
  const uuid = `urn:uuid:ant-pdf-studio-${Date.now()}`;

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="pub-id">${uuid}</dc:identifier>
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:language>${escapeXml(lang)}</dc:language>
    <dc:creator>${escapeXml(BRAND.name)}</dc:creator>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
  </spine>
</package>`,
  );

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeXml(lang)}">
<head><title>${escapeXml(title)}</title></head>
<body>
  <nav epub:type="toc"><h1>${escapeXml(title)}</h1><ol><li><a href="chapter1.xhtml">${escapeXml(title)}</a></li></ol></nav>
</body>
</html>`,
  );

  zip.file(
    'OEBPS/chapter1.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${escapeXml(lang)}">
<head><title>${escapeXml(title)}</title></head>
<body>
  ${safeBody}
</body>
</html>`,
  );

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/**
 * Parses CSV or TSV into a 2D table array for direct editable Word table import.
 */
export function parseDelimitedTable(rawText: string, delimiter: ',' | '\t' = ','): string[][] {
  const cleaned = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"' && cleaned[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&amp;/g, '&');
}

function columnLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

export interface ParsedXlsxWorkbook {
  sheets: Array<{ name: string; rows: string[][] }>;
  primaryRows: string[][];
  combinedHtml: string;
  combinedText: string;
}

/**
 * Safely imports an OOXML Excel Spreadsheet (.xlsx) after Zip Bomb & Path Traversal auditing.
 * Supports sharedStrings, inlineStr, and numeric/cached formula values across all sheets.
 */
export async function importXlsxEditable(data: ArrayBuffer | Uint8Array): Promise<ParsedXlsxWorkbook> {
  const { entries } = await auditAndExtractZipEntries(data, {
    exactNames: ['xl/sharedStrings.xml', 'xl/workbook.xml'],
    prefixes: ['xl/worksheets/'],
  });
  const utf8 = new TextDecoder('utf-8');

  // 1. Parse optional sharedStrings table
  const sharedStrings: string[] = [];
  const ssBytes = entries.get('xl/sharedStrings.xml');
  if (ssBytes) {
    const ssXml = utf8.decode(ssBytes);
    const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/gi;
    let m: RegExpExecArray | null;
    while ((m = siRe.exec(ssXml)) !== null) {
      const texts: string[] = [];
      const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/gi;
      let tm: RegExpExecArray | null;
      while ((tm = tRe.exec(m[1])) !== null) {
        texts.push(decodeXmlEntities(tm[1]));
      }
      sharedStrings.push(texts.join(''));
    }
  }

  // 2. Discover sheet names from xl/workbook.xml if present
  const sheetNames: string[] = [];
  const wbBytes = entries.get('xl/workbook.xml');
  if (wbBytes) {
    const wbXml = utf8.decode(wbBytes);
    const sheetRe = /<sheet\b[^>]*name="([^"]+)"/gi;
    let sm: RegExpExecArray | null;
    while ((sm = sheetRe.exec(wbXml)) !== null) {
      sheetNames.push(decodeXmlEntities(sm[1]));
    }
  }

  // 3. Collect and numerically sort worksheet XML files
  const sheetPaths = Array.from(entries.keys())
    .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/sheet(\d+)\.xml$/i)?.[1] ?? 0);
      const nb = Number(b.match(/sheet(\d+)\.xml$/i)?.[1] ?? 0);
      return na - nb;
    });

  if (sheetPaths.length === 0) {
    throw new Error('Invalid XLSX workbook: no worksheet XML entries found.');
  }

  const sheets: ParsedXlsxWorkbook['sheets'] = [];

  for (let sIdx = 0; sIdx < sheetPaths.length; sIdx++) {
    const xml = utf8.decode(entries.get(sheetPaths[sIdx])!);
    const rows: string[][] = [];
    const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/gi;
    let rm: RegExpExecArray | null;
    while ((rm = rowRe.exec(xml)) !== null) {
      const rowCells: string[] = [];
      const cellRe = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/gi;
      let cm: RegExpExecArray | null;
      while ((cm = cellRe.exec(rm[1])) !== null) {
        const attrs = cm[1] || '';
        const body = cm[2] || '';
        const refLetters = attrs.match(/\br="([A-Z]+)\d+"/i)?.[1]?.toUpperCase();
        const typeAttr = attrs.match(/\bt="([^"]+)"/i)?.[1] ?? '';

        let val = '';
        if (typeAttr === 'inlineStr') {
          const tParts: string[] = [];
          const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/gi;
          let tm: RegExpExecArray | null;
          while ((tm = tRe.exec(body)) !== null) tParts.push(decodeXmlEntities(tm[1]));
          val = tParts.join('');
        } else {
          const vMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/i);
          if (vMatch) {
            const rawVal = decodeXmlEntities(vMatch[1].trim());
            if (typeAttr === 's') {
              const ssIdx = Number(rawVal);
              val = Number.isInteger(ssIdx) && ssIdx >= 0 && ssIdx < sharedStrings.length ? sharedStrings[ssIdx] : '';
            } else if (typeAttr === 'b') {
              val = rawVal === '1' ? 'TRUE' : 'FALSE';
            } else {
              val = rawVal;
            }
          }
        }

        const targetCol = refLetters ? columnLettersToIndex(refLetters) : rowCells.length;
        while (rowCells.length < targetCol) rowCells.push('');
        rowCells[targetCol] = val;
      }

      if (rowCells.some((c) => c.trim().length > 0)) {
        rows.push(rowCells);
      }
    }

    // Normalize column count per sheet so HTML/Tiptap tables remain rectangular
    const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const normalizedRows = rows.map((r) => {
      const padded = [...r];
      while (padded.length < maxCols) padded.push('');
      return padded;
    });

    sheets.push({
      name: sheetNames[sIdx] || `Sheet ${sIdx + 1}`,
      rows: normalizedRows,
    });
  }

  const htmlBlocks = sheets.map((sh) => {
    if (sh.rows.length === 0) return `<h2>${escapeXml(sh.name)}</h2><p>(Empty sheet)</p>`;
    const trHtml = sh.rows
      .map(
        (r, ri) =>
          `<tr>${r
            .map((c) => (ri === 0 ? `<th>${escapeXml(c)}</th>` : `<td>${escapeXml(c)}</td>`))
            .join('')}</tr>`,
      )
      .join('');
    return `<section><h2>${escapeXml(sh.name)}</h2><table><tbody>${trHtml}</tbody></table></section>`;
  });

  const textBlocks = sheets.map(
    (sh) => `# ${sh.name}\n${sh.rows.map((r) => r.join('\t')).join('\n')}`,
  );

  return {
    sheets,
    primaryRows: sheets[0]?.rows ?? [],
    combinedHtml: sanitizeHtmlToString(htmlBlocks.join('\n')),
    combinedText: textBlocks.join('\n\n'),
  };
}

export interface ParsedPptxPresentation {
  slides: Array<{ slideNumber: number; title: string; paragraphs: string[]; notes: string }>;
  combinedHtml: string;
  combinedText: string;
}

/**
 * Safely imports an OOXML PowerPoint Presentation (.pptx) after Zip Bomb & Path Traversal auditing.
 * Extracts slide text in exact slide order alongside optional speaker notes, with full HTML sanitization.
 */
export async function importPptxReadable(data: ArrayBuffer | Uint8Array): Promise<ParsedPptxPresentation> {
  const { entries } = await auditAndExtractZipEntries(data, {
    prefixes: ['ppt/slides/', 'ppt/notesSlides/'],
  });
  const utf8 = new TextDecoder('utf-8');

  const slidePaths = Array.from(entries.keys())
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml$/i)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml$/i)?.[1] ?? 0);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('Invalid PPTX presentation: no slide XML entries found.');
  }

  const extractParagraphs = (xml: string): string[] => {
    const paragraphs: string[] = [];
    const pRe = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi;
    let pm: RegExpExecArray | null;
    while ((pm = pRe.exec(xml)) !== null) {
      const runs: string[] = [];
      const tRe = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi;
      let tm: RegExpExecArray | null;
      while ((tm = tRe.exec(pm[1])) !== null) {
        runs.push(decodeXmlEntities(tm[1]));
      }
      const line = runs.join('').trim();
      if (line) paragraphs.push(line);
    }
    return paragraphs;
  };

  const slides: ParsedPptxPresentation['slides'] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const slideNum = i + 1;
    const slideXml = utf8.decode(entries.get(slidePaths[i])!);
    const paragraphs = extractParagraphs(slideXml);
    const title = paragraphs[0] || `Slide ${slideNum}`;

    const notesBytes = entries.get(`ppt/notesSlides/notesSlide${slideNum}.xml`);
    const notes = notesBytes ? extractParagraphs(utf8.decode(notesBytes)).join('\n') : '';

    slides.push({ slideNumber: slideNum, title, paragraphs, notes });
  }

  const htmlParts = slides.map((s) => {
    const body = s.paragraphs
      .slice(1)
      .map((p) => `<p>${escapeXml(p)}</p>`)
      .join('');
    const notesHtml = s.notes
      ? `<blockquote><strong>Notes:</strong> ${escapeXml(s.notes)}</blockquote>`
      : '';
    return `<section><h2>Slide ${s.slideNumber}: ${escapeXml(s.title)}</h2>${body}${notesHtml}</section>`;
  });

  const textParts = slides.map(
    (s) =>
      `[Slide ${s.slideNumber}] ${s.paragraphs.join('\n')}${s.notes ? `\nNotes: ${s.notes}` : ''}`,
  );

  return {
    slides,
    combinedHtml: sanitizeHtmlToString(htmlParts.join('\n<hr/>\n')),
    combinedText: textParts.join('\n\n'),
  };
}

/**
 * Registers Phase 4 extended format adapters into the central FormatAdapterRegistry.
 */
export function registerExtendedFormatAdapters(): void {
  formatRegistry.register({
    id: 'odt',
    name: 'OpenDocument Text (ODT)',
    category: 'office-text',
    extensions: ['.odt'],
    mimeTypes: ['application/vnd.oasis.opendocument.text'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: true,
      preserveStructure: 'partial',
    },
    notes: 'Native client-side ODT import/export compatible with LibreOffice Writer.',
  });

  formatRegistry.register({
    id: 'epub',
    name: 'EPUB E-Book',
    category: 'ebook',
    extensions: ['.epub'],
    mimeTypes: ['application/epub+zip'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: false,
      convert: true,
      export: true,
      search: true,
      readMetadata: true,
      preserveStructure: 'partial',
    },
    notes: 'DRM-free EPUB sanitized reader with text selection transfer + EPUB 3 export.',
  });

  formatRegistry.register({
    id: 'rtf',
    name: 'Rich Text Format (RTF)',
    category: 'office-text',
    extensions: ['.rtf'],
    mimeTypes: ['application/rtf'],
    implemented: true,
    capabilities: {
      open: false,
      view: false,
      selectText: false,
      extractText: false,
      edit: false,
      convert: true,
      export: true,
      search: false,
      readMetadata: false,
      preserveStructure: 'partial',
    },
    notes: 'Unicode-safe Turkish RTF export from the working editor.',
  });

  formatRegistry.register({
    id: 'csv',
    name: 'CSV / TSV Table',
    category: 'spreadsheet',
    extensions: ['.csv', '.tsv'],
    mimeTypes: ['text/csv', 'text/tab-separated-values'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: false,
      preserveStructure: 'full',
    },
    notes: 'Imports as editable table into working editor; exports Literature Matrix & flashcards.',
  });

  formatRegistry.register({
    id: 'xlsx',
    name: 'Excel Spreadsheet (XLSX)',
    category: 'spreadsheet',
    extensions: ['.xlsx'],
    mimeTypes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: false,
      convert: true,
      export: true,
      search: true,
      readMetadata: false,
      preserveStructure: 'partial',
    },
    notes: 'Zip-audited native OOXML multi-sheet reader (1-click editable Word table import) + Literature Matrix XLSX export.',
  });

  formatRegistry.register({
    id: 'pptx',
    name: 'PowerPoint Presentation (PPTX)',
    category: 'presentation',
    extensions: ['.pptx'],
    mimeTypes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: false,
      convert: true,
      export: false,
      search: true,
      readMetadata: false,
      preserveStructure: 'partial',
    },
    notes: 'Zip-audited sanitized slide-by-slide & speaker notes reader with text transfer into working editor.',
  });

  formatRegistry.register({
    id: 'udf',
    name: 'UYAP Document Format (UDF)',
    category: 'office-text',
    extensions: ['.udf'],
    mimeTypes: ['application/vnd.uyap.udf', 'application/zip'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: true,
      preserveStructure: 'partial',
    },
    notes: 'Full Turkish UYAP (.udf) import, editing, e-İmza (sign.sgn) detection, and export to UDF/PDF/DOCX/ODT/RTF/HTML.',
  });
}
