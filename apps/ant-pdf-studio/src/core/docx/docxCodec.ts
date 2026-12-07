import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import mammoth from 'mammoth';
import type { JSONContent } from '@tiptap/core';
import { loadAndAuditZip } from '../security/zipGuard';
import { sanitizeHtmlToString } from '../security/htmlSanitizer';
import { DEFAULT_PAGE_SETUP, type PageSetupConfig } from '../storage/types';
import { BRAND } from '../../config/brand';

export interface ConversionReport {
  direction: 'import-docx' | 'export-docx';
  preserved: string[];
  warnings: string[];
  stats: {
    paragraphs: number;
    headings: number;
    tables: number;
    images: number;
    sourceLinks: number;
  };
}

/**
 * Inspects a `.docx` OOXML ZIP package after Zip Bomb auditing to detect unsupported Word
 * features (VBA macros, SmartArt, Track Changes, Comments, VML shapes) so nothing is silently lost.
 */
export async function importDocxEditable(
  arrayBuffer: ArrayBuffer,
): Promise<{ html: string; report: ConversionReport }> {
  const { zip } = await loadAndAuditZip(arrayBuffer);

  const preserved: string[] = [];
  const warnings: string[] = [];

  const fileNames = Object.keys(zip.files);
  if (fileNames.some((f) => f.toLowerCase().includes('vbaproject.bin'))) {
    warnings.push('VBA macros (vbaProject.bin) were detected and disabled for security.');
  }
  if (fileNames.some((f) => f.startsWith('word/diagrams/'))) {
    warnings.push('SmartArt diagrams were detected; complex vector diagrams may require manual review.');
  }
  if (fileNames.some((f) => f === 'word/comments.xml')) {
    warnings.push('Word margin comments were detected in the source package (not yet imported inline).');
  }

  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('Invalid DOCX package: missing word/document.xml');
  }
  const docXml = await docXmlFile.async('string');
  if (/<w:ins\b|<w:del\b/.test(docXml)) {
    warnings.push('Word Track Changes revisions (<w:ins>/<w:del>) were detected in the original document.');
  }
  if (/<v:shape\b|<w:drawing>[\s\S]*?<wps:wsp/.test(docXml)) {
    warnings.push('Drawing canvas / text-box shapes were detected and may flatten into standard paragraphs.');
  }

  // Run mammoth to convert OOXML into semantic editable HTML (supports both browser arrayBuffer and Node Buffer)
  const mammothInput =
    typeof Buffer !== 'undefined'
      ? ({ buffer: Buffer.from(arrayBuffer), arrayBuffer } as unknown as { arrayBuffer: ArrayBuffer })
      : { arrayBuffer };
  const mammothResult = await mammoth.convertToHtml(mammothInput);
  for (const msg of mammothResult.messages) {
    if (msg.type === 'warning' || msg.type === 'error') {
      warnings.push(msg.message);
    }
  }

  const safeHtml = sanitizeHtmlToString(mammothResult.value);

  const headingsCount = (safeHtml.match(/<h[1-6]\b/gi) ?? []).length;
  const paragraphsCount = (safeHtml.match(/<p\b/gi) ?? []).length;
  const tablesCount = (safeHtml.match(/<table\b/gi) ?? []).length;
  const imagesCount = (safeHtml.match(/<img\b/gi) ?? []).length;

  if (paragraphsCount > 0) preserved.push(`${paragraphsCount} editable paragraphs`);
  if (headingsCount > 0) preserved.push(`${headingsCount} headings`);
  if (tablesCount > 0) preserved.push(`${tablesCount} editable tables`);
  if (imagesCount > 0) preserved.push(`${imagesCount} embedded images`);

  return {
    html: safeHtml || '<p></p>',
    report: {
      direction: 'import-docx',
      preserved,
      warnings,
      stats: {
        paragraphs: paragraphsCount,
        headings: headingsCount,
        tables: tablesCount,
        images: imagesCount,
        sourceLinks: 0,
      },
    },
  };
}

function mapAlignment(align?: string): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  switch (align) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'justify':
      return AlignmentType.JUSTIFIED;
    case 'left':
      return AlignmentType.LEFT;
    default:
      return undefined;
  }
}

function mapHeadingLevel(level: number): (typeof HeadingLevel)[keyof typeof HeadingLevel] {
  switch (level) {
    case 1:
      return HeadingLevel.HEADING_1;
    case 2:
      return HeadingLevel.HEADING_2;
    case 3:
      return HeadingLevel.HEADING_3;
    case 4:
      return HeadingLevel.HEADING_4;
    case 5:
      return HeadingLevel.HEADING_5;
    default:
      return HeadingLevel.HEADING_6;
  }
}

function normalizeHexColor(val?: string): string | undefined {
  if (!val) return undefined;
  const clean = val.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  return undefined;
}

function dataUrlToBytes(src: string): { bytes: Uint8Array; type: 'png' | 'jpg' | 'gif' | 'bmp' } | null {
  const m = src.match(/^data:image\/(png|jpeg|jpg|gif|bmp);base64,(.+)$/i);
  if (!m) return null;
  const rawType = m[1].toLowerCase();
  const type: 'png' | 'jpg' | 'gif' | 'bmp' = rawType === 'jpeg' ? 'jpg' : (rawType as 'png' | 'jpg' | 'gif' | 'bmp');
  const binStr = atob(m[2]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return { bytes, type };
}

function buildTextRuns(nodes: JSONContent[] | undefined): TextRun[] {
  if (!nodes || nodes.length === 0) return [new TextRun('')];
  const runs: TextRun[] = [];

  for (const node of nodes) {
    if (node.type === 'hardBreak') {
      runs.push(new TextRun({ break: 1 }));
      continue;
    }
    if (node.type === 'text') {
      const marks = node.marks ?? [];
      let bold = false;
      let italics = false;
      let underline: { type: 'single' } | undefined;
      let strike = false;
      let subScript = false;
      let superScript = false;
      let color: string | undefined;
      let font: string | undefined;
      let size: number | undefined;
      let shading: { type: typeof ShadingType.CLEAR; fill: string; color: string } | undefined;

      for (const mark of marks) {
        if (mark.type === 'bold') bold = true;
        else if (mark.type === 'italic') italics = true;
        else if (mark.type === 'underline') underline = { type: 'single' };
        else if (mark.type === 'strike') strike = true;
        else if (mark.type === 'subscript') subScript = true;
        else if (mark.type === 'superscript') superScript = true;
        else if (mark.type === 'highlight') {
          const fill = normalizeHexColor(mark.attrs?.color) ?? 'FEF08A';
          shading = { type: ShadingType.CLEAR, fill, color: 'auto' };
        } else if (mark.type === 'textStyle') {
          color = normalizeHexColor(mark.attrs?.color) ?? color;
          if (typeof mark.attrs?.fontFamily === 'string' && mark.attrs.fontFamily.trim()) {
            font = mark.attrs.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
          }
          if (typeof mark.attrs?.fontSize === 'string') {
            const pt = parseFloat(mark.attrs.fontSize);
            if (!Number.isNaN(pt) && pt >= 6 && pt <= 96) {
              size = Math.round(pt * 2); // OOXML uses half-points
            }
          }
        }
      }

      runs.push(
        new TextRun({
          text: node.text ?? '',
          bold,
          italics,
          underline,
          strike,
          subScript,
          superScript,
          color,
          font,
          size,
          shading,
        }),
      );
    }
  }
  return runs.length > 0 ? runs : [new TextRun('')];
}

function getPageDimensionsMm(setup: PageSetupConfig): { widthMm: number; heightMm: number } {
  const base =
    setup.size === 'A5'
      ? { widthMm: 148, heightMm: 210 }
      : setup.size === 'Letter'
        ? { widthMm: 215.9, heightMm: 279.4 }
        : { widthMm: 210, heightMm: 297 };

  if (setup.orientation === 'landscape') {
    return { widthMm: base.heightMm, heightMm: base.widthMm };
  }
  return base;
}

/**
 * Generates a genuine, fully editable OOXML `.docx` document from ProseMirror/Tiptap JSON.
 * NEVER rasterizes pages into images.
 */
export async function exportEditorToDocx(
  docJson: JSONContent,
  title: string,
  pageSetup: PageSetupConfig = DEFAULT_PAGE_SETUP,
): Promise<{ bytes: Uint8Array; report: ConversionReport }> {
  const children: Array<Paragraph | Table> = [];
  const stats = {
    paragraphs: 0,
    headings: 0,
    tables: 0,
    images: 0,
    sourceLinks: 0,
  };
  const warnings: string[] = [];

  const convertBlocks = (nodes: JSONContent[] | undefined, listContext?: { ordered: boolean }) => {
    if (!nodes) return;

    for (const node of nodes) {
      switch (node.type) {
        case 'heading': {
          stats.headings++;
          const level = Number(node.attrs?.level ?? 1);
          children.push(
            new Paragraph({
              heading: mapHeadingLevel(level),
              alignment: mapAlignment(node.attrs?.textAlign),
              children: buildTextRuns(node.content),
              spacing: { before: 220, after: 120 },
            }),
          );
          break;
        }
        case 'paragraph': {
          stats.paragraphs++;
          children.push(
            new Paragraph({
              alignment: mapAlignment(node.attrs?.textAlign),
              bullet: listContext && !listContext.ordered ? { level: 0 } : undefined,
              children: buildTextRuns(node.content),
              spacing: {
                after: 120,
                line: Math.round((pageSetup.lineSpacing || 1.5) * 240),
              },
            }),
          );
          break;
        }
        case 'blockquote': {
          const inner = node.content ?? [];
          for (const sub of inner) {
            stats.paragraphs++;
            children.push(
              new Paragraph({
                indent: { left: 540 },
                border: {
                  left: { color: '3B82F6', space: 12, style: BorderStyle.SINGLE, size: 16 },
                },
                children: buildTextRuns(sub.content),
                spacing: { before: 80, after: 100 },
              }),
            );
          }
          break;
        }
        case 'sourceQuote': {
          stats.sourceLinks++;
          const quoteText = String(node.attrs?.quoteText ?? '');
          const citationLabel = String(node.attrs?.citationLabel ?? '');
          const sourceName = String(node.attrs?.sourceDocName ?? '');
          const pageNumber = node.attrs?.pageNumber;

          for (const para of quoteText.split(/\n{2,}/)) {
            stats.paragraphs++;
            children.push(
              new Paragraph({
                indent: { left: 540 },
                border: {
                  left: { color: '1D4ED8', space: 12, style: BorderStyle.SINGLE, size: 18 },
                },
                shading: { type: ShadingType.CLEAR, fill: 'F1F5F9', color: 'auto' },
                children: [new TextRun({ text: para, italics: true })],
                spacing: { before: 80, after: 60 },
              }),
            );
          }
          const provenanceLine = citationLabel
            ? `${citationLabel} — [${sourceName}${pageNumber ? `, s. ${pageNumber}` : ''}]`
            : `${sourceName}${pageNumber ? `, s. ${pageNumber}` : ''}`;
          children.push(
            new Paragraph({
              indent: { left: 540 },
              children: [
                new TextRun({
                  text: provenanceLine,
                  size: 18,
                  color: '475569',
                  bold: true,
                }),
              ],
              spacing: { after: 160 },
            }),
          );
          break;
        }
        case 'bulletList': {
          for (const li of node.content ?? []) {
            convertBlocks(li.content, { ordered: false });
          }
          break;
        }
        case 'orderedList': {
          let idx = 1;
          for (const li of node.content ?? []) {
            for (const sub of li.content ?? []) {
              stats.paragraphs++;
              children.push(
                new Paragraph({
                  indent: { left: 360 },
                  children: [new TextRun({ text: `${idx}. `, bold: true }), ...buildTextRuns(sub.content)],
                  spacing: { after: 80 },
                }),
              );
            }
            idx++;
          }
          break;
        }
        case 'table': {
          stats.tables++;
          const rows: TableRow[] = [];
          for (const tr of node.content ?? []) {
            const cells: TableCell[] = [];
            for (const tc of tr.content ?? []) {
              const isHeader = tc.type === 'tableHeader';
              const cellParas = (tc.content ?? []).map(
                (p) =>
                  new Paragraph({
                    children: buildTextRuns(p.content),
                  }),
              );
              cells.push(
                new TableCell({
                  shading: isHeader
                    ? { type: ShadingType.CLEAR, fill: 'E2E8F0', color: 'auto' }
                    : undefined,
                  children: cellParas.length > 0 ? cellParas : [new Paragraph('')],
                }),
              );
            }
            if (cells.length > 0) {
              rows.push(new TableRow({ children: cells }));
            }
          }
          if (rows.length > 0) {
            children.push(
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                rows,
              }),
            );
            children.push(new Paragraph({ text: '', spacing: { after: 120 } }));
          }
          break;
        }
        case 'image': {
          const src = String(node.attrs?.src ?? '');
          const decoded = dataUrlToBytes(src);
          if (decoded) {
            stats.images++;
            children.push(
              new Paragraph({
                children: [
                  new ImageRun({
                    data: decoded.bytes,
                    transformation: { width: 420, height: 260 },
                    type: decoded.type,
                  }),
                ],
                spacing: { before: 120, after: 120 },
              }),
            );
          } else {
            warnings.push('An external or non-base64 image could not be embedded in DOCX.');
          }
          break;
        }
        case 'pageBreak': {
          children.push(new Paragraph({ children: [new PageBreak()] }));
          break;
        }
        case 'horizontalRule': {
          children.push(
            new Paragraph({
              border: { bottom: { color: 'CBD5E1', space: 4, style: BorderStyle.SINGLE, size: 6 } },
              text: '',
            }),
          );
          break;
        }
        default: {
          if (node.content) {
            convertBlocks(node.content);
          }
        }
      }
    }
  };

  convertBlocks(docJson.content);
  if (children.length === 0) {
    children.push(new Paragraph(''));
  }

  if (stats.sourceLinks > 0) {
    warnings.push(
      `Bidirectional PDF coordinate jump links (${stats.sourceLinks}) are preserved in DOCX as formatted source citations with file & page provenance (clickable PDF jumps remain active inside ${BRAND.name} projects).`,
    );
  }

  const dims = getPageDimensionsMm(pageSetup);
  const docxDoc = new Document({
    creator: BRAND.name,
    title,
    description: `Exported by ${BRAND.name} ${BRAND.version}`,
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(dims.widthMm),
              height: convertMillimetersToTwip(dims.heightMm),
              orientation:
                pageSetup.orientation === 'landscape'
                  ? PageOrientation.LANDSCAPE
                  : PageOrientation.PORTRAIT,
            },
            margin: {
              top: convertMillimetersToTwip(pageSetup.marginTopMm),
              bottom: convertMillimetersToTwip(pageSetup.marginBottomMm),
              left: convertMillimetersToTwip(pageSetup.marginLeftMm),
              right: convertMillimetersToTwip(pageSetup.marginRightMm),
            },
          },
        },
        children,
      },
    ],
  });

  const arrayBuffer = await Packer.toArrayBuffer(docxDoc);
  const bytes = new Uint8Array(arrayBuffer);

  const preserved: string[] = [];
  if (stats.headings) preserved.push(`${stats.headings} headings`);
  if (stats.paragraphs) preserved.push(`${stats.paragraphs} editable paragraphs`);
  if (stats.tables) preserved.push(`${stats.tables} editable tables`);
  if (stats.images) preserved.push(`${stats.images} embedded images`);
  if (stats.sourceLinks) preserved.push(`${stats.sourceLinks} attributed source quotes`);

  return {
    bytes,
    report: {
      direction: 'export-docx',
      preserved,
      warnings,
      stats,
    },
  };
}
