import { PDFDocument, PageSizes, rgb, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { JSONContent } from '@tiptap/core';
import { getBundledUnicodeFonts } from '../pdf/fontLoader';
import { sanitizeHtmlToString } from '../security/htmlSanitizer';
import { validateSafeExternalUrl } from '../security/urlGuard';
import { DEFAULT_PAGE_SETUP, type PageSetupConfig, type PdfAnnotationRecord } from '../storage/types';
import { BRAND } from '../../config/brand';

function extractPlainText(node: JSONContent | undefined): string {
  if (!node) return '';
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'sourceQuote') {
    const q = String(node.attrs?.quoteText ?? '');
    const c = String(node.attrs?.citationLabel ?? '');
    return c ? `"${q}"\n${c}` : q;
  }
  return (node.content ?? []).map(extractPlainText).join('');
}

export function countEditorStats(docJson: JSONContent): { words: number; chars: number } {
  const blocks: string[] = [];
  const walk = (n: JSONContent) => {
    if (n.type === 'text' && n.text) blocks.push(n.text);
    else if (n.type === 'sourceQuote' && n.attrs?.quoteText) blocks.push(String(n.attrs.quoteText));
    else if (n.content) {
      for (const child of n.content) walk(child);
      if (['paragraph', 'heading', 'listItem', 'blockquote'].includes(n.type ?? '')) {
        blocks.push('\n');
      }
    }
  };
  walk(docJson);
  const full = blocks.join('').replace(/\n+/g, ' ').trim();
  const words = full ? full.split(/\s+/).filter(Boolean).length : 0;
  const chars = full.length;
  return { words, chars };
}

export function exportEditorToPlainText(docJson: JSONContent): string {
  const lines: string[] = [];
  for (const node of docJson.content ?? []) {
    if (node.type === 'heading' || node.type === 'paragraph') {
      lines.push(extractPlainText(node));
    } else if (node.type === 'blockquote') {
      lines.push(`> ${extractPlainText(node)}`);
    } else if (node.type === 'sourceQuote') {
      lines.push(`> ${String(node.attrs?.quoteText ?? '')}`);
      if (node.attrs?.citationLabel) lines.push(`  ${String(node.attrs.citationLabel)}`);
    } else if (node.type === 'bulletList') {
      for (const li of node.content ?? []) {
        lines.push(`- ${extractPlainText(li)}`);
      }
    } else if (node.type === 'orderedList') {
      (node.content ?? []).forEach((li, idx) => lines.push(`${idx + 1}. ${extractPlainText(li)}`));
    } else if (node.type === 'table') {
      for (const row of node.content ?? []) {
        const cells = (row.content ?? []).map((cell) => extractPlainText(cell).replace(/\s+/g, ' ').trim());
        lines.push(cells.join('\t'));
      }
    }
  }
  return lines.join('\n\n').trim() + '\n';
}

export function exportEditorToMarkdown(docJson: JSONContent, title?: string): string {
  const blocks: string[] = [];
  if (title?.trim()) {
    blocks.push(`<!-- Exported by ${BRAND.name} -->`);
  }

  for (const node of docJson.content ?? []) {
    if (node.type === 'heading') {
      const level = Math.max(1, Math.min(6, Number(node.attrs?.level ?? 1)));
      blocks.push(`${'#'.repeat(level)} ${serializeInlineMd(node.content)}`);
    } else if (node.type === 'paragraph') {
      const txt = serializeInlineMd(node.content);
      if (txt.trim()) blocks.push(txt);
    } else if (node.type === 'blockquote') {
      blocks.push(
        (node.content ?? [])
          .map((p) => `> ${serializeInlineMd(p.content)}`)
          .join('\n'),
      );
    } else if (node.type === 'sourceQuote') {
      const quote = String(node.attrs?.quoteText ?? '')
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n');
      const label = String(node.attrs?.citationLabel ?? '');
      const src = String(node.attrs?.sourceDocName ?? '');
      const pg = node.attrs?.pageNumber ? `, p. ${node.attrs.pageNumber}` : '';
      blocks.push(`${quote}\n>\n> — **${label || src}** (${src}${pg})`);
    } else if (node.type === 'bulletList') {
      blocks.push(
        (node.content ?? []).map((li) => `- ${extractPlainText(li).trim()}`).join('\n'),
      );
    } else if (node.type === 'orderedList') {
      blocks.push(
        (node.content ?? []).map((li, i) => `${i + 1}. ${extractPlainText(li).trim()}`).join('\n'),
      );
    } else if (node.type === 'table') {
      const rows = (node.content ?? []).map((tr) =>
        (tr.content ?? []).map((tc) => extractPlainText(tc).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()),
      );
      if (rows.length > 0) {
        const header = `| ${rows[0].join(' | ')} |`;
        const sep = `| ${rows[0].map(() => '---').join(' | ')} |`;
        const body = rows.slice(1).map((r) => `| ${r.join(' | ')} |`);
        blocks.push([header, sep, ...body].join('\n'));
      }
    } else if (node.type === 'horizontalRule' || node.type === 'pageBreak') {
      blocks.push('---');
    }
  }
  return blocks.join('\n\n') + '\n';
}

function serializeInlineMd(nodes: JSONContent[] | undefined): string {
  if (!nodes) return '';
  return nodes
    .map((n) => {
      if (n.type === 'hardBreak') return '  \n';
      if (n.type !== 'text') return '';
      let t = n.text ?? '';
      for (const mark of n.marks ?? []) {
        if (mark.type === 'bold') t = `**${t}**`;
        else if (mark.type === 'italic') t = `*${t}*`;
        else if (mark.type === 'strike') t = `~~${t}~~`;
        else if (mark.type === 'code') t = `\`${t}\``;
        else if (mark.type === 'link' && mark.attrs?.href) {
          const checked = validateSafeExternalUrl(String(mark.attrs.href));
          if (checked.safe && checked.normalizedUrl) {
            t = `[${t}](${checked.normalizedUrl})`;
          }
        }
      }
      return t;
    })
    .join('');
}

export function exportEditorToStandaloneHtml(bodyHtml: string, title: string, lang = 'tr'): string {
  const escapedTitle = title.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c] ?? c));
  const safeLang = /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/.test(lang) ? lang : 'tr';
  const safeBody = sanitizeHtmlToString(bodyHtml);
  return `<!doctype html>
<html lang="${safeLang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none';" />
  <title>${escapedTitle}</title>
  <style>
    body { font-family: "Segoe UI", system-ui, -apple-system, sans-serif; max-width: 800px; margin: 40px auto; padding: 0 24px; line-height: 1.65; color: #1e293b; }
    blockquote { border-inline-start: 4px solid #2563eb; margin-inline-start: 0; padding: 8px 16px; background: #f8fafc; }
    table { border-collapse: collapse; width: 100%; margin: 16px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: start; }
    th { background: #f1f5f9; }
    img { max-width: 100%; height: auto; }
  </style>
</head>
<body>
${safeBody}
</body>
</html>
`;
}

function wrapTextToLines(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const rawParagraph of text.split('\n')) {
    const words = rawParagraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

/**
 * Exports ProseMirror/Tiptap document JSON into a Unicode-safe PDF embedding Noto Sans (OFL-1.1),
 * preserving Turkish characters (ğüşiöçĞÜŞİÖÇ), headings, blockquotes, source citations, and tables.
 */
export async function exportEditorToUnicodePdf(
  docJson: JSONContent,
  title: string,
  pageSetup: PageSetupConfig = DEFAULT_PAGE_SETUP,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(title);
  pdf.setCreator(BRAND.name);
  pdf.setProducer(BRAND.name);

  const { regular, bold } = await getBundledUnicodeFonts();
  const fontReg = await pdf.embedFont(regular);
  const fontBold = await pdf.embedFont(bold);

  const baseSize: [number, number] =
    pageSetup.size === 'A5'
      ? PageSizes.A5
      : pageSetup.size === 'Letter'
        ? PageSizes.Letter
        : PageSizes.A4;
  const dims: [number, number] =
    pageSetup.orientation === 'landscape' ? [baseSize[1], baseSize[0]] : baseSize;

  const mmToPt = 2.83465;
  const marginLeft = Math.max(24, pageSetup.marginLeftMm * mmToPt);
  const marginRight = Math.max(24, pageSetup.marginRightMm * mmToPt);
  const marginTop = Math.max(28, pageSetup.marginTopMm * mmToPt);
  const marginBottom = Math.max(32, pageSetup.marginBottomMm * mmToPt);
  const contentWidth = dims[0] - marginLeft - marginRight;

  let page = pdf.addPage(dims);
  let cursorY = dims[1] - marginTop;

  const ensureSpace = (neededPt: number) => {
    if (cursorY - neededPt < marginBottom) {
      page = pdf.addPage(dims);
      cursorY = dims[1] - marginTop;
    }
  };

  const drawWrapped = (
    text: string,
    opts: { font: PDFFont; size: number; indent?: number; color?: [number, number, number]; gapAfter?: number; barColor?: [number, number, number] },
  ) => {
    const indent = opts.indent ?? 0;
    const lineHeight = opts.size * (pageSetup.lineSpacing || 1.45);
    const lines = wrapTextToLines(text, opts.font, opts.size, Math.max(60, contentWidth - indent));
    const [r, g, b] = opts.color ?? [0.1, 0.13, 0.18];

    for (const line of lines) {
      ensureSpace(lineHeight);
      if (opts.barColor) {
        page.drawRectangle({
          x: marginLeft + indent - 10,
          y: cursorY - 3,
          width: 2.5,
          height: lineHeight,
          color: rgb(opts.barColor[0], opts.barColor[1], opts.barColor[2]),
        });
      }
      if (line) {
        page.drawText(line, {
          x: marginLeft + indent,
          y: cursorY,
          size: opts.size,
          font: opts.font,
          color: rgb(r, g, b),
        });
      }
      cursorY -= lineHeight;
    }
    cursorY -= opts.gapAfter ?? 6;
  };

  for (const node of docJson.content ?? []) {
    if (node.type === 'heading') {
      const level = Number(node.attrs?.level ?? 1);
      const size = level === 1 ? 18 : level === 2 ? 14.5 : 12.5;
      ensureSpace(size * 2);
      drawWrapped(extractPlainText(node), {
        font: fontBold,
        size,
        color: [0.06, 0.12, 0.24],
        gapAfter: 8,
      });
    } else if (node.type === 'paragraph') {
      const txt = extractPlainText(node);
      if (txt.trim()) {
        drawWrapped(txt, { font: fontReg, size: 10.5, gapAfter: 6 });
      }
    } else if (node.type === 'blockquote') {
      drawWrapped(extractPlainText(node), {
        font: fontReg,
        size: 10,
        indent: 18,
        color: [0.22, 0.27, 0.35],
        barColor: [0.23, 0.51, 0.96],
        gapAfter: 8,
      });
    } else if (node.type === 'sourceQuote') {
      const q = String(node.attrs?.quoteText ?? '');
      const cit = String(node.attrs?.citationLabel ?? '');
      const src = String(node.attrs?.sourceDocName ?? '');
      const pg = node.attrs?.pageNumber;
      drawWrapped(q, {
        font: fontReg,
        size: 10,
        indent: 18,
        color: [0.15, 0.2, 0.28],
        barColor: [0.11, 0.31, 0.85],
        gapAfter: 3,
      });
      drawWrapped(
        `${cit || src}${pg ? ` — [${src}, s. ${pg}]` : ''}`,
        {
          font: fontBold,
          size: 8.8,
          indent: 18,
          color: [0.27, 0.36, 0.48],
          gapAfter: 10,
        },
      );
    } else if (node.type === 'bulletList') {
      for (const li of node.content ?? []) {
        drawWrapped(`• ${extractPlainText(li).trim()}`, { font: fontReg, size: 10.5, indent: 14, gapAfter: 3 });
      }
      cursorY -= 4;
    } else if (node.type === 'orderedList') {
      (node.content ?? []).forEach((li, i) => {
        drawWrapped(`${i + 1}. ${extractPlainText(li).trim()}`, { font: fontReg, size: 10.5, indent: 14, gapAfter: 3 });
      });
      cursorY -= 4;
    } else if (node.type === 'table') {
      const rows = (node.content ?? []).map((tr) =>
        (tr.content ?? []).map((tc) => extractPlainText(tc).replace(/\s+/g, ' ').trim()),
      );
      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const line = rows[rIdx].join('  |  ');
        drawWrapped(line, {
          font: rIdx === 0 ? fontBold : fontReg,
          size: 9.5,
          indent: 4,
          color: rIdx === 0 ? [0.08, 0.14, 0.25] : [0.16, 0.2, 0.26],
          gapAfter: 4,
        });
      }
      cursorY -= 6;
    } else if (node.type === 'pageBreak') {
      page = pdf.addPage(dims);
      cursorY = dims[1] - marginTop;
    }
  }

  // Footer page numbering
  const allPages = pdf.getPages();
  allPages.forEach((p, idx) => {
    const footer = `${idx + 1} / ${allPages.length}`;
    const w = fontReg.widthOfTextAtSize(footer, 8.5);
    p.drawText(footer, {
      x: dims[0] - marginRight - w,
      y: 16,
      size: 8.5,
      font: fontReg,
      color: rgb(0.45, 0.5, 0.56),
    });
  });

  return pdf.save();
}

export function exportAnnotationsToMarkdown(annotations: PdfAnnotationRecord[]): string {
  const lines = [`# Annotations & Highlights (${BRAND.name})`, ''];
  for (const ann of annotations) {
    lines.push(`## ${ann.docName} — Page ${ann.pageNumber} [${ann.color}]`);
    if (ann.selectedText) {
      lines.push(`> ${ann.selectedText}`);
    }
    if (ann.noteText) {
      lines.push(`\n**Note:** ${ann.noteText}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
