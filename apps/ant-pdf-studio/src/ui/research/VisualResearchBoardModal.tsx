import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Link2,
  Network,
  Plus,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  exportVisualBoardToPdf,
  renderVisualBoardToPngDataUrl,
} from '../../core/research/visualBoard';
import { createId } from '../../core/storage/workspaceStore';
import { platformAdapter } from '../../platform/adapter';
import type {
  SourceLinkPayload,
  VisualBoardCard,
  VisualBoardEdge,
  VisualBoardRecord,
} from '../../core/storage/types';

interface VisualResearchBoardModalProps {
  open: boolean;
  board: VisualBoardRecord;
  onClose: () => void;
  onChangeBoard: (updated: VisualBoardRecord) => void;
  onJumpToSource: (payload: SourceLinkPayload) => void;
  onNotify: (msg: string) => void;
}

export const VisualResearchBoardModal: React.FC<VisualResearchBoardModalProps> = ({
  open,
  board,
  onClose,
  onChangeBoard,
  onJumpToSource,
  onNotify,
}) => {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [zoom, setZoom] = useState(1);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [edgeLabel, setEdgeLabel] = useState('');
  const [draggingCard, setDraggingCard] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const addCard = (kind: VisualBoardCard['kind']) => {
    const colorMap: Record<VisualBoardCard['kind'], VisualBoardCard['color']> = {
      quote: 'blue',
      note: 'amber',
      hypothesis: 'green',
      group: 'slate',
    };
    const offset = (board.cards.length % 6) * 42;
    const card: VisualBoardCard = {
      id: createId('card'),
      kind,
      title:
        kind === 'hypothesis'
          ? t.researchSuite.addHypothesisCard
          : kind === 'group'
            ? t.researchSuite.addGroupCard
            : t.researchSuite.addNoteCard,
      body: '',
      color: colorMap[kind],
      x: 60 + offset,
      y: 60 + offset,
      width: kind === 'group' ? 320 : 250,
      height: kind === 'group' ? 160 : 150,
    };
    onChangeBoard({ ...board, cards: [...board.cards, card], updatedAt: Date.now() });
  };

  const updateCard = (id: string, patch: Partial<VisualBoardCard>) => {
    onChangeBoard({
      ...board,
      cards: board.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      updatedAt: Date.now(),
    });
  };

  const deleteCard = (id: string) => {
    onChangeBoard({
      ...board,
      cards: board.cards.filter((c) => c.id !== id),
      edges: board.edges.filter((e) => e.fromCardId !== id && e.toCardId !== id),
      updatedAt: Date.now(),
    });
  };

  const handleCardConnectClick = (cardId: string) => {
    if (!connectFromId) {
      setConnectFromId(cardId);
      return;
    }
    if (connectFromId === cardId) {
      setConnectFromId(null);
      return;
    }
    const edge: VisualBoardEdge = {
      id: createId('edge'),
      fromCardId: connectFromId,
      toCardId: cardId,
      label: edgeLabel.trim(),
    };
    onChangeBoard({ ...board, edges: [...board.edges, edge], updatedAt: Date.now() });
    setConnectFromId(null);
    setEdgeLabel('');
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingCard) return;
    const dx = (e.clientX - draggingCard.startClientX) / zoom;
    const dy = (e.clientY - draggingCard.startClientY) / zoom;
    updateCard(draggingCard.id, {
      x: Math.max(10, Math.round(draggingCard.origX + dx)),
      y: Math.max(10, Math.round(draggingCard.origY + dy)),
    });
  };

  const handleExportPng = async () => {
    const dataUrl = renderVisualBoardToPngDataUrl(board);
    if (!dataUrl) return;
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    await platformAdapter.saveBlob(blob, {
      suggestedName: `${board.name}.png`,
      mimeType: 'image/png',
      extension: '.png',
    });
    onNotify(`${t.common.export} (PNG)`);
  };

  const handleExportPdf = async () => {
    const bytes = await exportVisualBoardToPdf(board);
    await platformAdapter.saveBlob(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), {
      suggestedName: `${board.name}.pdf`,
      mimeType: 'application/pdf',
      extension: '.pdf',
    });
    onNotify(`${t.common.export} (PDF)`);
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog fullscreen-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
      }}
    >
      <div className="dialog-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Network size={18} aria-hidden="true" />
          <h1 id={titleId}>{t.researchSuite.boardTitle}</h1>
          <input
            type="text"
            aria-label={t.researchSuite.boardTitle}
            value={board.name}
            onChange={(e) => onChangeBoard({ ...board, name: e.target.value, updatedAt: Date.now() })}
            style={{ padding: '4px 8px', fontWeight: 600 }}
          />
        </div>
        <button type="button" className="btn-icon" aria-label={t.common.close} onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body" style={{ flex: 1, minBlockSize: 0 }}>
        {/* Canvas Toolbar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            <button type="button" className="btn-primary" onClick={() => addCard('note')}>
              <Plus size={13} aria-hidden="true" /> {t.researchSuite.addNoteCard}
            </button>
            <button type="button" className="btn-pill" onClick={() => addCard('hypothesis')}>
              <Plus size={13} aria-hidden="true" /> {t.researchSuite.addHypothesisCard}
            </button>
            <button type="button" className="btn-pill" onClick={() => addCard('group')}>
              <Plus size={13} aria-hidden="true" /> {t.researchSuite.addGroupCard}
            </button>
            <input
              type="text"
              placeholder={t.researchSuite.edgeLabelPlaceholder}
              value={edgeLabel}
              onChange={(e) => setEdgeLabel(e.target.value)}
              style={{ padding: '4px 8px', width: '190px' }}
            />
            {connectFromId && <span className="badge badge-warn">{t.researchSuite.connectPrompt}</span>}
          </div>

          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn-icon"
              aria-label={t.menu.zoomOut}
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
            >
              <ZoomOut size={15} aria-hidden="true" />
            </button>
            <span style={{ fontWeight: 600 }}>{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="btn-icon"
              aria-label={t.menu.zoomIn}
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
            >
              <ZoomIn size={15} aria-hidden="true" />
            </button>
            <button type="button" className="btn-pill" onClick={() => void handleExportPng()}>
              <Download size={12} aria-hidden="true" /> {t.researchSuite.exportPng}
            </button>
            <button type="button" className="btn-pill" onClick={() => void handleExportPdf()}>
              <Download size={12} aria-hidden="true" /> {t.researchSuite.exportPdf}
            </button>
          </div>
        </div>

        {/* Infinite Scrollable Dot-Grid Concept Canvas */}
        <div
          className="visual-board-viewport"
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingCard(null)}
        >
          <div
            className="visual-board-stage"
            style={{ transform: `scale(${zoom})`, transformOrigin: '0 0' }}
          >
            {/* SVG Relationship Arrows */}
            <svg className="visual-board-svg" width={2200} height={1400} aria-hidden="true">
              <defs>
                <marker id="ant-arrow" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                  <polygon points="0 0, 10 3.5, 0 7" fill="var(--accent)" />
                </marker>
              </defs>
              {board.edges.map((edge) => {
                const a = board.cards.find((c) => c.id === edge.fromCardId);
                const b = board.cards.find((c) => c.id === edge.toCardId);
                if (!a || !b) return null;
                const x1 = a.x + a.width / 2;
                const y1 = a.y + a.height / 2;
                const x2 = b.x + b.width / 2;
                const y2 = b.y + b.height / 2;
                return (
                  <g key={edge.id}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="var(--accent)"
                      strokeWidth={2}
                      markerEnd="url(#ant-arrow)"
                    />
                    {edge.label && (
                      <text
                        x={(x1 + x2) / 2}
                        y={(y1 + y2) / 2 - 6}
                        fill="var(--accent)"
                        fontSize="12"
                        fontWeight="700"
                        textAnchor="middle"
                      >
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Draggable Research Cards */}
            {board.cards.map((card) => (
              <div
                key={card.id}
                className={`board-card board-card-${card.color} ${connectFromId === card.id ? 'connecting' : ''}`}
                style={{
                  left: `${card.x}px`,
                  top: `${card.y}px`,
                  width: `${card.width}px`,
                  minBlockSize: `${card.height}px`,
                }}
              >
                <div
                  className="board-card-head"
                  onPointerDown={(e) => {
                    if ((e.target as HTMLElement).closest('button,input,select')) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDraggingCard({
                      id: card.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: card.x,
                      origY: card.y,
                    });
                  }}
                >
                  <input
                    type="text"
                    className="board-card-title"
                    value={card.title}
                    aria-label="Card title"
                    onChange={(e) => updateCard(card.id, { title: e.target.value })}
                  />
                  <div style={{ display: 'inline-flex', gap: '2px' }}>
                    <button
                      type="button"
                      className="btn-icon"
                      style={{ minBlockSize: '22px', minInlineSize: '22px', padding: '2px' }}
                      title={t.researchSuite.connectCards}
                      aria-label={t.researchSuite.connectCards}
                      onClick={() => handleCardConnectClick(card.id)}
                    >
                      <Link2 size={12} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      style={{ minBlockSize: '22px', minInlineSize: '22px', padding: '2px' }}
                      aria-label={t.common.delete}
                      onClick={() => deleteCard(card.id)}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={4}
                  className="board-card-body"
                  aria-label="Card content"
                  value={card.body}
                  onChange={(e) => updateCard(card.id, { body: e.target.value })}
                />

                <div className="board-card-foot">
                  <select
                    aria-label="Card color"
                    value={card.color}
                    onChange={(e) => updateCard(card.id, { color: e.target.value as VisualBoardCard['color'] })}
                    style={{ fontSize: '11px', padding: '1px 4px' }}
                  >
                    <option value="blue">Blue</option>
                    <option value="amber">Amber</option>
                    <option value="green">Green</option>
                    <option value="pink">Pink</option>
                    <option value="slate">Slate</option>
                  </select>

                  {card.sourceLink && (
                    <button
                      type="button"
                      className="ant-source-jump-btn"
                      onClick={() => {
                        onClose();
                        onJumpToSource(card.sourceLink!);
                      }}
                    >
                      <ExternalLink size={11} aria-hidden="true" />
                      {card.sourceLink.sourceDocName.slice(0, 18)} p.{card.sourceLink.pageNumber}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </dialog>
  );
};
