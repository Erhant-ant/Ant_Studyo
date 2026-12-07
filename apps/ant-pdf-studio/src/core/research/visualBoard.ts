import { PDFDocument, PageSizes, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { BRAND } from '../../config/brand';
import { getBundledUnicodeFonts } from '../pdf/fontLoader';
import type { VisualBoardCard, VisualBoardRecord } from '../storage/types';

export function createEmptyResearchBoard(
  id: string,
  workspaceId: string,
  name: string,
): VisualBoardRecord {
  const now = Date.now();
  return {
    id,
    workspaceId,
    name,
    cards: [],
    edges: [],
    createdAt: now,
    updatedAt: now,
  };
}

const CARD_BG_MAP: Record<VisualBoardCard['color'], [number, number, number]> = {
  blue: [0.93, 0.96, 1],
  amber: [1, 0.98, 0.9],
  green: [0.93, 0.99, 0.95],
  pink: [0.99, 0.94, 0.97],
  slate: [0.95, 0.96, 0.98],
};

/**
 * Exports a Visual Research Board (cards + directional relationship arrows) to a clean A4 Landscape PDF.
 */
export async function exportVisualBoardToPdf(board: VisualBoardRecord): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(board.name);
  pdf.setCreator(BRAND.name);

  const { regular, bold } = await getBundledUnicodeFonts();
  const fontReg = await pdf.embedFont(regular);
  const fontBold = await pdf.embedFont(bold);

  const pageDims: [number, number] = [PageSizes.A4[1], PageSizes.A4[0]];
  const page = pdf.addPage(pageDims);
  const [pageW, pageH] = pageDims;

  page.drawText(`${board.name} — ${BRAND.name}`, {
    x: 28,
    y: pageH - 28,
    size: 13,
    font: fontBold,
    color: rgb(0.09, 0.16, 0.3),
  });

  if (board.cards.length === 0) {
    return pdf.save();
  }

  // Fit arbitrary canvas card coordinates cleanly inside the landscape page
  const minX = Math.min(...board.cards.map((c) => c.x));
  const minY = Math.min(...board.cards.map((c) => c.y));
  const maxX = Math.max(...board.cards.map((c) => c.x + c.width));
  const maxY = Math.max(...board.cards.map((c) => c.y + c.height));
  const spanX = Math.max(400, maxX - minX);
  const spanY = Math.max(300, maxY - minY);
  const scale = Math.min((pageW - 64) / spanX, (pageH - 76) / spanY, 1);

  const mapPt = (x: number, y: number) => ({
    px: 32 + (x - minX) * scale,
    py: pageH - 48 - (y - minY) * scale,
  });

  // Draw connection edges first
  for (const edge of board.edges) {
    const from = board.cards.find((c) => c.id === edge.fromCardId);
    const to = board.cards.find((c) => c.id === edge.toCardId);
    if (!from || !to) continue;
    const p1 = mapPt(from.x + from.width / 2, from.y + from.height / 2);
    const p2 = mapPt(to.x + to.width / 2, to.y + to.height / 2);
    page.drawLine({
      start: { x: p1.px, y: p1.py },
      end: { x: p2.px, y: p2.py },
      thickness: 1.5,
      color: rgb(0.24, 0.44, 0.8),
    });
    if (edge.label) {
      page.drawText(edge.label.slice(0, 28), {
        x: (p1.px + p2.px) / 2,
        y: (p1.py + p2.py) / 2 + 4,
        size: 7.5,
        font: fontBold,
        color: rgb(0.18, 0.32, 0.6),
      });
    }
  }

  // Draw cards
  for (const card of board.cards) {
    const topLeft = mapPt(card.x, card.y);
    const w = Math.max(90, card.width * scale);
    const h = Math.max(54, card.height * scale);
    const bg = CARD_BG_MAP[card.color] ?? CARD_BG_MAP.slate;

    page.drawRectangle({
      x: topLeft.px,
      y: topLeft.py - h,
      width: w,
      height: h,
      color: rgb(bg[0], bg[1], bg[2]),
      borderColor: rgb(0.25, 0.45, 0.78),
      borderWidth: 1,
    });

    page.drawText(card.title.slice(0, 36), {
      x: topLeft.px + 6,
      y: topLeft.py - 14,
      size: 8.5,
      font: fontBold,
      color: rgb(0.08, 0.13, 0.22),
    });

    const body = card.body.replace(/\s+/g, ' ').slice(0, 140);
    page.drawText(body, {
      x: topLeft.px + 6,
      y: topLeft.py - 28,
      size: 7.5,
      font: fontReg,
      maxWidth: w - 12,
      lineHeight: 10,
      color: rgb(0.18, 0.22, 0.3),
    });
  }

  return pdf.save();
}

/**
 * Renders a Visual Research Board to a crisp high-DPI PNG data URL using HTML5 Canvas.
 */
export function renderVisualBoardToPngDataUrl(board: VisualBoardRecord): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 1000;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle research dot grid
  ctx.fillStyle = '#cbd5e1';
  for (let gx = 24; gx < canvas.width; gx += 32) {
    for (let gy = 24; gy < canvas.height; gy += 32) {
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px "Segoe UI", sans-serif';
  ctx.fillText(`${board.name} — ${BRAND.name}`, 28, 38);

  if (board.cards.length === 0) return canvas.toDataURL('image/png');

  const minX = Math.min(...board.cards.map((c) => c.x));
  const minY = Math.min(...board.cards.map((c) => c.y));
  const maxX = Math.max(...board.cards.map((c) => c.x + c.width));
  const maxY = Math.max(...board.cards.map((c) => c.y + c.height));
  const scale = Math.min(1480 / Math.max(400, maxX - minX), 880 / Math.max(300, maxY - minY), 1.35);

  const tx = (x: number) => 60 + (x - minX) * scale;
  const ty = (y: number) => 70 + (y - minY) * scale;

  // Draw edges
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2.5;
  for (const edge of board.edges) {
    const a = board.cards.find((c) => c.id === edge.fromCardId);
    const b = board.cards.find((c) => c.id === edge.toCardId);
    if (!a || !b) continue;
    const x1 = tx(a.x + a.width / 2);
    const y1 = ty(a.y + a.height / 2);
    const x2 = tx(b.x + b.width / 2);
    const y2 = ty(b.y + b.height / 2);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (edge.label) {
      ctx.fillStyle = '#1e40af';
      ctx.font = 'bold 13px "Segoe UI", sans-serif';
      ctx.fillText(edge.label, (x1 + x2) / 2 + 6, (y1 + y2) / 2 - 4);
    }
  }

  const hexMap: Record<VisualBoardCard['color'], string> = {
    blue: '#eff6ff',
    amber: '#fffbeb',
    green: '#f0fdf4',
    pink: '#fdf2f8',
    slate: '#f1f5f9',
  };

  for (const card of board.cards) {
    const cx = tx(card.x);
    const cy = ty(card.y);
    const cw = Math.max(160, card.width * scale);
    const ch = Math.max(100, card.height * scale);

    ctx.fillStyle = hexMap[card.color] ?? '#ffffff';
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.fillRect(cx, cy, cw, ch);
    ctx.strokeRect(cx, cy, cw, ch);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 15px "Segoe UI", sans-serif';
    ctx.fillText(card.title.slice(0, 32), cx + 12, cy + 24);

    ctx.fillStyle = '#334155';
    ctx.font = '13px "Segoe UI", sans-serif';
    const words = card.body.split(/\s+/);
    let line = '';
    let ly = cy + 46;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > cw - 24 && line) {
        ctx.fillText(line, cx + 12, ly);
        line = w;
        ly += 18;
        if (ly > cy + ch - 12) break;
      } else {
        line = test;
      }
    }
    if (line && ly <= cy + ch - 10) {
      ctx.fillText(line, cx + 12, ly);
    }
  }

  return canvas.toDataURL('image/png');
}
