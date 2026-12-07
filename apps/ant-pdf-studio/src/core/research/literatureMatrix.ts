import {
  Document,
  HeadingLevel,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { PDFDocument, PageSizes, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { BRAND } from '../../config/brand';
import { buildXlsxWorkbook } from '../export/xlsxWriter';
import { getBundledUnicodeFonts } from '../pdf/fontLoader';
import type { LiteratureMatrixColumn, LiteratureMatrixRecord, LiteratureMatrixRow } from '../storage/types';

export function createDefaultMatrixColumns(locale: 'tr-TR' | 'en-US' = 'tr-TR'): LiteratureMatrixColumn[] {
  const isTr = locale === 'tr-TR';
  return [
    { id: 'author', label: isTr ? 'Yazar' : 'Author' },
    { id: 'year', label: isTr ? 'Yayın Yılı' : 'Year' },
    { id: 'title', label: isTr ? 'Araştırma Başlığı' : 'Study Title' },
    { id: 'purpose', label: isTr ? 'Araştırmanın Amacı' : 'Research Purpose' },
    { id: 'method', label: isTr ? 'Araştırma Yöntemi' : 'Methodology' },
    { id: 'sample', label: isTr ? 'Örneklem' : 'Sample' },
    { id: 'scales', label: isTr ? 'Kullanılan Ölçekler' : 'Scales / Instruments' },
    { id: 'dependentVar', label: isTr ? 'Bağımlı Değişkenler' : 'Dependent Variables' },
    { id: 'independentVar', label: isTr ? 'Bağımsız Değişkenler' : 'Independent Variables' },
    { id: 'findings', label: isTr ? 'Temel Bulgular' : 'Key Findings' },
    { id: 'limitations', label: isTr ? 'Sınırlılıklar' : 'Limitations' },
    { id: 'evaluation', label: isTr ? 'Kullanıcı Değerlendirmesi' : 'Researcher Evaluation' },
    { id: 'sourcePage', label: isTr ? 'Kaynak ve Sayfa No' : 'Source & Page' },
  ];
}

export function createEmptyMatrix(
  id: string,
  workspaceId: string,
  name: string,
  locale: 'tr-TR' | 'en-US' = 'tr-TR',
): LiteratureMatrixRecord {
  const now = Date.now();
  return {
    id,
    workspaceId,
    name,
    columns: createDefaultMatrixColumns(locale),
    rows: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function reorderMatrixColumn(
  matrix: LiteratureMatrixRecord,
  columnId: string,
  direction: -1 | 1,
): LiteratureMatrixRecord {
  const idx = matrix.columns.findIndex((c) => c.id === columnId);
  const nextIdx = idx + direction;
  if (idx < 0 || nextIdx < 0 || nextIdx >= matrix.columns.length) return matrix;
  const cols = [...matrix.columns];
  [cols[idx], cols[nextIdx]] = [cols[nextIdx], cols[idx]];
  return { ...matrix, columns: cols, updatedAt: Date.now() };
}

export function appendTextToMatrixCell(
  matrix: LiteratureMatrixRecord,
  rowId: string,
  columnId: string,
  text: string,
  sourceInfo?: { docId: string; docName: string; pageNumber: number },
): LiteratureMatrixRecord {
  const rows: LiteratureMatrixRow[] = matrix.rows.map((r) => {
    if (r.id !== rowId) return r;
    const prev = (r.cells[columnId] ?? '').trim();
    const merged = prev ? `${prev}\n${text.trim()}` : text.trim();
    const nextCells = { ...r.cells, [columnId]: merged };
    if (sourceInfo && !nextCells.sourcePage) {
      nextCells.sourcePage = `${sourceInfo.docName}, s. ${sourceInfo.pageNumber}`;
    } else if (sourceInfo && !nextCells.sourcePage.includes(`s. ${sourceInfo.pageNumber}`)) {
      nextCells.sourcePage = `${nextCells.sourcePage}; s. ${sourceInfo.pageNumber}`;
    }
    return {
      ...r,
      cells: nextCells,
      sourceDocId: r.sourceDocId || sourceInfo?.docId,
      sourceDocName: r.sourceDocName || sourceInfo?.docName,
      sourcePage: r.sourcePage || sourceInfo?.pageNumber,
      updatedAt: Date.now(),
    };
  });
  return { ...matrix, rows, updatedAt: Date.now() };
}

export function exportMatrixToCsv(matrix: LiteratureMatrixRecord): string {
  const escapeCsv = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = matrix.columns.map((c) => escapeCsv(c.label)).join(',');
  const lines = matrix.rows.map((row) =>
    matrix.columns.map((c) => escapeCsv(row.cells[c.id] ?? '')).join(','),
  );
  return `\uFEFF${header}\n${lines.join('\n')}\n`;
}

export function exportMatrixToJson(matrix: LiteratureMatrixRecord): string {
  const structured = {
    name: matrix.name,
    exportedBy: `${BRAND.name} ${BRAND.version}`,
    exportedAt: new Date().toISOString(),
    columns: matrix.columns,
    studies: matrix.rows.map((r) => ({
      id: r.id,
      sourceDocName: r.sourceDocName,
      sourcePage: r.sourcePage,
      fields: Object.fromEntries(matrix.columns.map((c) => [c.label, r.cells[c.id] ?? ''])),
    })),
  };
  return JSON.stringify(structured, null, 2);
}

export async function exportMatrixToXlsx(matrix: LiteratureMatrixRecord): Promise<Uint8Array> {
  const headers = matrix.columns.map((c) => c.label);
  const rows = matrix.rows.map((r) => matrix.columns.map((c) => r.cells[c.id] ?? ''));
  return buildXlsxWorkbook(matrix.name, headers, rows);
}

export async function exportMatrixToDocx(matrix: LiteratureMatrixRecord): Promise<Uint8Array> {
  const headerRow = new TableRow({
    tableHeader: true,
    children: matrix.columns.map(
      (c) =>
        new TableCell({
          shading: { type: ShadingType.CLEAR, fill: 'E2E8F0', color: 'auto' },
          children: [new Paragraph({ children: [new TextRun({ text: c.label, bold: true, size: 18 })] })],
        }),
    ),
  });

  const dataRows = matrix.rows.map(
    (r) =>
      new TableRow({
        children: matrix.columns.map(
          (c) =>
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: r.cells[c.id] ?? '', size: 18 })] })],
            }),
        ),
      }),
  );

  const doc = new Document({
    creator: BRAND.name,
    title: matrix.name,
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.LANDSCAPE,
            },
          },
        },
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: matrix.name, bold: true })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow, ...dataRows],
          }),
        ],
      },
    ],
  });

  const buf = await Packer.toArrayBuffer(doc);
  return new Uint8Array(buf);
}

export async function exportMatrixToPdf(matrix: LiteratureMatrixRecord): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(matrix.name);
  pdf.setCreator(BRAND.name);

  const { regular, bold } = await getBundledUnicodeFonts();
  const fontReg = await pdf.embedFont(regular);
  const fontBold = await pdf.embedFont(bold);

  const landscapeA4: [number, number] = [PageSizes.A4[1], PageSizes.A4[0]];
  let page = pdf.addPage(landscapeA4);
  let y = landscapeA4[1] - 42;

  page.drawText(matrix.name, { x: 32, y, size: 15, font: fontBold, color: rgb(0.08, 0.14, 0.28) });
  y -= 24;

  for (let rIdx = 0; rIdx < matrix.rows.length; rIdx++) {
    const row = matrix.rows[rIdx];
    if (y < 90) {
      page = pdf.addPage(landscapeA4);
      y = landscapeA4[1] - 42;
    }
    const studyTitle =
      row.cells.title || row.cells.author || row.sourceDocName || `Study #${rIdx + 1}`;
    page.drawText(`${rIdx + 1}. ${studyTitle}`, {
      x: 32,
      y,
      size: 11.5,
      font: fontBold,
      color: rgb(0.11, 0.31, 0.75),
    });
    y -= 16;

    for (const col of matrix.columns) {
      const val = (row.cells[col.id] ?? '').replace(/\s+/g, ' ').trim();
      if (!val) continue;
      if (y < 42) {
        page = pdf.addPage(landscapeA4);
        y = landscapeA4[1] - 42;
      }
      const line = `${col.label}: ${val.slice(0, 125)}${val.length > 125 ? '…' : ''}`;
      page.drawText(line, { x: 44, y, size: 9, font: fontReg, color: rgb(0.14, 0.18, 0.24) });
      y -= 13;
    }
    y -= 8;
  }

  return pdf.save();
}
