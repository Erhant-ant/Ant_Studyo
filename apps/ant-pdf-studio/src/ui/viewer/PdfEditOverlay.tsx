import React, { useRef } from 'react';
import { GripHorizontal, Trash2, Undo2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import type {
  EditablePdfTextBlock,
  PdfImageOverlay,
  PdfTableOverlay,
} from '../../core/pdf/pdfContentEditor';

interface PdfEditOverlayProps {
  pageNumber: number;
  pageWidthPx: number;
  pageHeightPx: number;
  baseWidthPt: number;
  baseHeightPt: number;
  scale: number;
  textBlocks: EditablePdfTextBlock[];
  tables: PdfTableOverlay[];
  images: PdfImageOverlay[];
  selectedBlockId: string | null;
  onSelectBlock: (id: string | null) => void;
  onUpdateBlock: (id: string, patch: Partial<EditablePdfTextBlock>) => void;
  onUpdateTable: (id: string, updater: (prev: PdfTableOverlay) => PdfTableOverlay) => void;
  onDeleteTable: (id: string) => void;
  onUpdateImage: (id: string, updater: (prev: PdfImageOverlay) => PdfImageOverlay) => void;
  onDeleteImage: (id: string) => void;
}

const PdfEditOverlayInner: React.FC<PdfEditOverlayProps> = ({
  pageNumber,
  pageWidthPx,
  pageHeightPx,
  baseWidthPt,
  baseHeightPt,
  scale,
  textBlocks,
  tables,
  images,
  selectedBlockId,
  onSelectBlock,
  onUpdateBlock,
  onUpdateTable,
  onDeleteTable,
  onUpdateImage,
  onDeleteImage,
}) => {
  const { t } = useI18n();
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const pageBlocks = textBlocks.filter((b) => b.pageNumber === pageNumber);
  const pageTables = tables.filter((tb) => tb.pageNumber === pageNumber);
  const pageImages = images.filter((im) => im.pageNumber === pageNumber);

  const startDragBlock = (blk: EditablePdfTextBlock) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origNormX = blk.normRect.x;
    const origNormY = blk.normRect.y;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / Math.max(1, pageWidthPx);
      const dy = (ev.clientY - startY) / Math.max(1, pageHeightPx);
      const nextX = Math.max(0.01, Math.min(0.95 - blk.normRect.width, origNormX + dx));
      const nextY = Math.max(0.01, Math.min(0.96 - blk.normRect.height, origNormY + dy));
      const nextPdfX = nextX * baseWidthPt;
      const nextPdfY = Math.max(8, baseHeightPt - nextY * baseHeightPt - blk.fontSize);
      onUpdateBlock(blk.id, {
        normRect: { ...blk.normRect, x: nextX, y: nextY },
        pdfX: nextPdfX,
        pdfY: nextPdfY,
        modified: true,
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startDragTable = (tbl: PdfTableOverlay) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = tbl.normRect.x;
    const origY = tbl.normRect.y;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / Math.max(1, pageWidthPx);
      const dy = (ev.clientY - startY) / Math.max(1, pageHeightPx);
      onUpdateTable(tbl.id, (prev) => ({
        ...prev,
        normRect: {
          ...prev.normRect,
          x: Math.max(0.01, Math.min(0.95 - prev.normRect.width, origX + dx)),
          y: Math.max(0.01, Math.min(0.9, origY + dy)),
        },
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startDragImage = (img: PdfImageOverlay) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = img.normRect.x;
    const origY = img.normRect.y;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / Math.max(1, pageWidthPx);
      const dy = (ev.clientY - startY) / Math.max(1, pageHeightPx);
      onUpdateImage(img.id, (prev) => ({
        ...prev,
        normRect: {
          ...prev.normRect,
          x: Math.max(0.01, Math.min(0.96 - prev.normRect.width, origX + dx)),
          y: Math.max(0.01, Math.min(0.96 - prev.normRect.height, origY + dy)),
        },
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      ref={overlayRef}
      className="pdf-edit-overlay"
      onClick={(e) => {
        if (e.target === overlayRef.current) onSelectBlock(null);
      }}
    >
      {/* 1. Existing & Newly Added Interactive Text Blocks */}
      {pageBlocks.map((blk) => {
        const isSelected = selectedBlockId === blk.id;
        const isModified = Boolean(blk.modified || blk.isNew);
        const isDeleted = Boolean(blk.deleted);

        return (
          <div
            key={blk.id}
            data-edit-block={blk.id}
            data-orig-text={blk.originalText}
            title={blk.originalText || t.pdfEditor.clickToEditHint}
            className={`pdf-edit-block ${isSelected ? 'selected' : ''} ${isModified && !isDeleted ? 'modified' : ''} ${isDeleted ? 'deleted' : ''}`}
            style={{
              left: `${blk.normRect.x * 100}%`,
              top: `${blk.normRect.y * 100}%`,
              width: `${Math.max(blk.normRect.width * 100, isSelected ? 22 : 4)}%`,
              minHeight: `${Math.max(blk.normRect.height * 100, 2.2)}%`,
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (isDeleted) {
                onUpdateBlock(blk.id, { deleted: false });
              }
              onSelectBlock(blk.id);
            }}
          >
            {isSelected && !isDeleted && (
              <div className="pdf-edit-drag-handle" onPointerDown={startDragBlock(blk)}>
                <GripHorizontal size={11} aria-hidden="true" />
                <span>{Math.round(blk.fontSize)}pt</span>
                <button
                  type="button"
                  aria-label={t.pdfEditor.deleteBlock}
                  title={t.pdfEditor.deleteBlock}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateBlock(blk.id, { deleted: true, modified: true });
                    onSelectBlock(null);
                  }}
                  style={{
                    background: 'transparent',
                    border: 0,
                    color: '#fff',
                    padding: 0,
                    display: 'inline-flex',
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={10} aria-hidden="true" />
                </button>
              </div>
            )}

            {isDeleted ? (
              <span
                style={{
                  fontSize: `${Math.max(9, blk.fontSize * scale * 0.85)}px`,
                  color: '#b91c1c',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '0 2px',
                }}
              >
                <Undo2 size={10} aria-hidden="true" /> {blk.originalText}
              </span>
            ) : isSelected || isModified ? (
              <input
                type="text"
                aria-label={`Edit PDF text: ${blk.originalText.slice(0, 40)}`}
                className="pdf-edit-block-input"
                autoFocus={isSelected}
                value={blk.text}
                onChange={(e) => onUpdateBlock(blk.id, { text: e.target.value, modified: true })}
                style={{
                  fontSize: `${Math.max(9, blk.fontSize * scale)}px`,
                  fontWeight: blk.bold ? 700 : 400,
                  fontStyle: blk.italic ? 'italic' : 'normal',
                  color: blk.colorHex,
                  textAlign: blk.align,
                }}
              />
            ) : null}
          </div>
        );
      })}

      {/* 2. Editable PDF Table Overlays */}
      {pageTables.map((tbl) => (
        <div
          key={tbl.id}
          className="pdf-edit-table-box"
          style={{
            left: `${tbl.normRect.x * 100}%`,
            top: `${tbl.normRect.y * 100}%`,
            width: `${tbl.normRect.width * 100}%`,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="pdf-edit-drag-handle" onPointerDown={startDragTable(tbl)}>
            <GripHorizontal size={11} aria-hidden="true" />
            <span>
              {tbl.rows.length}×{tbl.rows[0]?.length ?? 1}
            </span>
            <button
              type="button"
              aria-label={t.common.delete}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onDeleteTable(tbl.id)}
              style={{ background: 'transparent', border: 0, color: '#fff', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
            >
              <Trash2 size={10} aria-hidden="true" />
            </button>
          </div>
          <table>
            <tbody>
              {tbl.rows.map((row, rIdx) => (
                <tr key={rIdx} style={{ background: rIdx === 0 ? '#e2e8f0' : '#ffffff' }}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>
                      <input
                        type="text"
                        aria-label={`Table row ${rIdx + 1} col ${cIdx + 1}`}
                        value={cell}
                        style={{ fontWeight: rIdx === 0 ? 700 : 400 }}
                        onChange={(e) => {
                          const val = e.target.value;
                          onUpdateTable(tbl.id, (prev) => ({
                            ...prev,
                            rows: prev.rows.map((r, ri) =>
                              ri === rIdx ? r.map((c, ci) => (ci === cIdx ? val : c)) : r,
                            ),
                          }));
                        }}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {/* 3. Draggable / Resizable PDF Image Overlays */}
      {pageImages.map((img) => (
        <div
          key={img.id}
          className="pdf-edit-image-box"
          style={{
            left: `${img.normRect.x * 100}%`,
            top: `${img.normRect.y * 100}%`,
            width: `${img.normRect.width * 100}%`,
            height: `${img.normRect.height * 100}%`,
          }}
          onPointerDown={startDragImage(img)}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="pdf-edit-drag-handle" onPointerDown={startDragImage(img)}>
            <GripHorizontal size={11} aria-hidden="true" />
            <button
              type="button"
              aria-label="Shrink image"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() =>
                onUpdateImage(img.id, (prev) => ({
                  ...prev,
                  normRect: {
                    ...prev.normRect,
                    width: Math.max(0.08, prev.normRect.width * 0.85),
                    height: Math.max(0.05, prev.normRect.height * 0.85),
                  },
                }))
              }
              style={{ background: 'transparent', border: 0, color: '#fff', padding: '0 3px', cursor: 'pointer' }}
            >
              −
            </button>
            <button
              type="button"
              aria-label="Enlarge image"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() =>
                onUpdateImage(img.id, (prev) => ({
                  ...prev,
                  normRect: {
                    ...prev.normRect,
                    width: Math.min(0.92, prev.normRect.width * 1.15),
                    height: Math.min(0.92, prev.normRect.height * 1.15),
                  },
                }))
              }
              style={{ background: 'transparent', border: 0, color: '#fff', padding: '0 3px', cursor: 'pointer' }}
            >
              +
            </button>
            <button
              type="button"
              aria-label={t.common.delete}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onDeleteImage(img.id)}
              style={{ background: 'transparent', border: 0, color: '#fff', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
            >
              <Trash2 size={10} aria-hidden="true" />
            </button>
          </div>
          {img.previewUrl && <img src={img.previewUrl} alt="Inserted PDF image" />}
        </div>
      ))}
    </div>
  );
};

export const PdfEditOverlay = React.memo(PdfEditOverlayInner);
