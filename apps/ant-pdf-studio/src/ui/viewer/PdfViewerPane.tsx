import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bold,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Crop,
  Download,
  Edit3,
  FilePlus2,
  FileText,
  Highlighter,
  ImagePlus,
  Maximize,
  Moon,
  MousePointer,
  Quote,
  Replace,
  RotateCw,
  ScrollText,
  Sparkles,
  StickyNote,
  Table as TableIcon,
  Type,
  Upload,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  applyPdfContentEdits,
  extractEditablePdfBlocks,
  type EditablePdfTextBlock,
  type PdfImageOverlay,
  type PdfTableOverlay,
} from '../../core/pdf/pdfContentEditor';
import { PdfEditOverlay } from './PdfEditOverlay';
import {
  extractItemsInNormalizedRect,
  extractPageExternalLinks,
  renderPdfPageToDom,
  type PdfPageLink,
} from '../../core/pdf/pdfViewerEngine';
import {
  cleanPdfText,
  extractTableFromPositionedItems,
} from '../../core/text/smartTextCleaner';
import type {
  AnnotationColor,
  CitationStyle,
  NormalizedRect,
  PdfAnnotationRecord,
  SourceLinkPayload,
  SourceMetadata,
} from '../../core/storage/types';
import { formatInlineCitation } from '../../core/research/citationEngine';
import { safeRenderHtml } from '../../core/security/htmlSanitizer';
import type {
  ActiveHighlightPulse,
  EditorHeadingItem,
  OpenDocumentTab,
  TransferRequest,
  TransferTarget,
  ViewerLayoutMode,
} from '../types';

interface PdfViewerPaneProps {
  tabs: OpenDocumentTab[];
  activeTab: OpenDocumentTab | null;
  layoutMode: ViewerLayoutMode;
  nightReading: boolean;
  annotations: PdfAnnotationRecord[];
  sources: SourceMetadata[];
  citationStyle: CitationStyle;
  activePulse: ActiveHighlightPulse | null;
  scrollCommand: { docId: string; pageNumber: number; nonce: number } | null;
  getEditorHeadings: () => EditorHeadingItem[];
  onSelectTab: (docId: string) => void;
  onCloseTab: (docId: string) => void;
  onUpdateTab: (docId: string, patch: Partial<OpenDocumentTab>) => void;
  onLayoutModeChange: (mode: ViewerLayoutMode) => void;
  onToggleNightReading: () => void;
  onOpenFilePicker: () => void;
  onOpenSamplePdf: () => void;
  onTransfer: (req: TransferRequest) => void;
  onAddAnnotation: (ann: Omit<PdfAnnotationRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>) => void;
  onSendToMatrix: (text: string, sourceLink: SourceLinkPayload, columnId: string) => void;
  onPinToBoard: (text: string, sourceLink: SourceLinkPayload) => void;
  matrixColumns: Array<{ id: string; label: string }>;
  onLookupGlossary: (word: string, sourceDocName?: string, pageNumber?: number) => void;
  onExternalLinkClick: (rawUrl: string) => void;
  onImportNonPdfToEditor: (tab: OpenDocumentTab) => void;
  onApplyEditedPdf: (
    docId: string,
    editedBytes: Uint8Array,
    summaryMsg: string,
    downloadCopy?: boolean,
  ) => Promise<void>;
  editModeToggleNonce?: number;
  onNotify: (msg: string) => void;
}

interface FloatingSelectionState {
  rawText: string;
  pageNumber: number;
  rects: NormalizedRect[];
  x: number;
  y: number;
}

interface AreaCaptureResult {
  pageNumber: number;
  rect: NormalizedRect;
  imageDataUrl: string;
  tableRows: string[][];
  assembledText: string;
  screenX: number;
  screenY: number;
}

interface PdfPageCanvasProps {
  tab: OpenDocumentTab;
  pageNumber: number;
  scale: number;
  rotation: number;
  nightReading: boolean;
  isAreaTool: boolean;
  isEditPdfMode: boolean;
  editTextBlocks: EditablePdfTextBlock[];
  editTables: PdfTableOverlay[];
  editImages: PdfImageOverlay[];
  selectedEditBlockId: string | null;
  onSelectEditBlock: (id: string | null) => void;
  onUpdateEditBlock: (id: string, patch: Partial<EditablePdfTextBlock>) => void;
  onUpdateEditTable: (id: string, updater: (prev: PdfTableOverlay) => PdfTableOverlay) => void;
  onDeleteEditTable: (id: string) => void;
  onUpdateEditImage: (id: string, updater: (prev: PdfImageOverlay) => PdfImageOverlay) => void;
  onDeleteEditImage: (id: string) => void;
  scrollRootRef: React.RefObject<HTMLDivElement | null>;
  pageAnnotations: PdfAnnotationRecord[];
  pulseRects: NormalizedRect[] | null;
  onVisible: (pageNumber: number) => void;
  onExternalLinkClick: (url: string) => void;
  onAreaCaptured: (capture: AreaCaptureResult) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  tab,
  pageNumber,
  scale,
  rotation,
  nightReading,
  isAreaTool,
  isEditPdfMode,
  editTextBlocks,
  editTables,
  editImages,
  selectedEditBlockId,
  onSelectEditBlock,
  onUpdateEditBlock,
  onUpdateEditTable,
  onDeleteEditTable,
  onUpdateEditImage,
  onDeleteEditImage,
  scrollRootRef,
  pageAnnotations,
  pulseRects,
  onVisible,
  onExternalLinkClick,
  onAreaCaptured,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const onVisibleRef = useRef(onVisible);
  onVisibleRef.current = onVisible;
  void onVisibleRef;
  const activeRenderRef = useRef<{ cancel: () => void; settled: Promise<void> } | null>(null);

  const [inWindow, setInWindow] = useState(Math.abs(pageNumber - tab.currentPage) <= 2);
  // Store true unscaled (scale=1) page dimensions so zoom/rotation updates ALL page boxes immediately
  const [baseSize, setBaseSize] = useState({ width: 595.28, height: 841.89 });
  const [links, setLinks] = useState<PdfPageLink[]>([]);
  const [dragBox, setDragBox] = useState<{ startX: number; startY: number; curX: number; curY: number } | null>(null);

  const isRotatedQuarter = ((rotation % 360) + 360) % 180 === 90;
  const dimensions = {
    width: Math.round((isRotatedQuarter ? baseSize.height : baseSize.width) * scale),
    height: Math.round((isRotatedQuarter ? baseSize.width : baseSize.height) * scale),
  };

  // Viewport-driven virtualization scoped to the PDF scroll container (±900px preload buffer).
  // Intentionally decoupled from currentPage tracking so preloaded off-screen pages never hijack currentPage!
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInWindow(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInWindow(entry.isIntersecting);
        }
      },
      { root: scrollRootRef.current, rootMargin: '900px 0px 900px 0px', threshold: 0 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [pageNumber, scrollRootRef]);

  // Render canvas & textLayer sequentially (never overlapping two render() calls on one canvas)
  useEffect(() => {
    const proxy = tab.pdf?.proxy;
    const canvas = canvasRef.current;
    if (!proxy || !canvas) return;

    if (!inWindow) {
      activeRenderRef.current?.cancel();
      canvas.width = 0;
      canvas.height = 0;
      if (textLayerRef.current) textLayerRef.current.replaceChildren();
      return;
    }

    let cancelled = false;
    let cancelCurrent: () => void = () => {
      cancelled = true;
    };

    const previous = activeRenderRef.current;
    if (previous) {
      previous.cancel();
    }

    const run = (async () => {
      if (previous) {
        await previous.settled.catch(() => undefined);
      }
      if (cancelled) return;
      try {
        const page = await proxy.getPage(pageNumber);
        if (cancelled) return;
        const vp1 = page.getViewport({ scale: 1, rotation: 0 });
        setBaseSize((prev) =>
          Math.abs(prev.width - vp1.width) > 0.5 || Math.abs(prev.height - vp1.height) > 0.5
            ? { width: vp1.width, height: vp1.height }
            : prev,
        );

        await renderPdfPageToDom(
          page,
          canvas,
          textLayerRef.current,
          scale,
          rotation,
          (cancelFn) => {
            cancelCurrent = () => {
              cancelled = true;
              cancelFn();
            };
            if (cancelled) cancelFn();
          },
        );
        if (cancelled) return;

        const pageLinks = await extractPageExternalLinks(page);
        if (!cancelled) setLinks(pageLinks);
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (!cancelled && name !== 'RenderingCancelledException') {
          console.error(`[AntPDF] Page ${pageNumber} render error:`, err);
        }
      }
    })();

    const entry = {
      cancel: () => cancelCurrent(),
      settled: run,
    };
    activeRenderRef.current = entry;

    return () => {
      cancelled = true;
      entry.cancel();
    };
  }, [tab.pdf, pageNumber, scale, rotation, inWindow]);

  const handleAreaPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isAreaTool) return;
    const bounds = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - bounds.left;
    const y = e.clientY - bounds.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragBox({ startX: x, startY: y, curX: x, curY: y });
  };

  const handleAreaPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragBox) return;
    const bounds = e.currentTarget.getBoundingClientRect();
    setDragBox({
      ...dragBox,
      curX: Math.max(0, Math.min(bounds.width, e.clientX - bounds.left)),
      curY: Math.max(0, Math.min(bounds.height, e.clientY - bounds.top)),
    });
  };

  const handleAreaPointerUp = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragBox || !canvasRef.current || !tab.pdf) {
      setDragBox(null);
      return;
    }
    const left = Math.min(dragBox.startX, dragBox.curX);
    const top = Math.min(dragBox.startY, dragBox.curY);
    const w = Math.abs(dragBox.curX - dragBox.startX);
    const h = Math.abs(dragBox.curY - dragBox.startY);
    setDragBox(null);

    if (w < 12 || h < 12) return;

    const normRect: NormalizedRect = {
      x: left / dimensions.width,
      y: top / dimensions.height,
      width: w / dimensions.width,
      height: h / dimensions.height,
    };

    // Crop high-DPI PNG image from rendered canvas
    const srcCanvas = canvasRef.current;
    const ratioX = srcCanvas.width / dimensions.width;
    const ratioY = srcCanvas.height / dimensions.height;
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = Math.max(1, Math.round(w * ratioX));
    cropCanvas.height = Math.max(1, Math.round(h * ratioY));
    const ctx = cropCanvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(
        srcCanvas,
        left * ratioX,
        top * ratioY,
        w * ratioX,
        h * ratioY,
        0,
        0,
        cropCanvas.width,
        cropCanvas.height,
      );
    }
    const imageDataUrl = cropCanvas.toDataURL('image/png');

    // Extract text items inside region for editable Table capture
    const page = await tab.pdf.proxy.getPage(pageNumber);
    const { items, assembledText } = await extractItemsInNormalizedRect(page, normRect);
    const tableRows = extractTableFromPositionedItems(items);

    onAreaCaptured({
      pageNumber,
      rect: normRect,
      imageDataUrl,
      tableRows,
      assembledText,
      screenX: e.clientX,
      screenY: e.clientY,
    });
  };

  return (
    <div
      ref={wrapperRef}
      data-pdf-page={pageNumber}
      className={`pdf-page-wrapper ${nightReading ? 'night-mode' : ''}`}
      style={{ width: `${dimensions.width}px`, height: `${dimensions.height}px` }}
    >
      <canvas ref={canvasRef} className="pdf-page-canvas" />
      <div ref={textLayerRef} className="textLayer" />

      {/* Persisted Highlights + Bidirectional Backlink Pulse Overlay */}
      <div className="pdf-overlay-layer">
        {pageAnnotations.map((ann) =>
          ann.rects.map((r, idx) => (
            <div
              key={`${ann.id}-${idx}`}
              className={`pdf-highlight-rect ${ann.color}`}
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.width * 100}%`,
                height: `${r.height * 100}%`,
              }}
              title={ann.noteText || ann.selectedText}
            />
          )),
        )}
        {pulseRects?.map((r, idx) => (
          <div
            key={`pulse-${idx}`}
            className="pdf-pulse-rect"
            style={{
              left: `${r.x * 100}%`,
              top: `${r.y * 100}%`,
              width: `${Math.max(4, r.width * 100)}%`,
              height: `${Math.max(2, r.height * 100)}%`,
            }}
          />
        ))}
      </div>

      {/* Safe External Link Hotspots */}
      {!isAreaTool && !isEditPdfMode &&
        links.map((link, idx) => (
          <button
            key={idx}
            type="button"
            className="pdf-link-hotspot"
            style={{
              left: `${link.rect.x * 100}%`,
              top: `${link.rect.y * 100}%`,
              width: `${link.rect.width * 100}%`,
              height: `${link.rect.height * 100}%`,
            }}
            aria-label={`External link: ${link.url}`}
            title={link.url}
            onClick={() => onExternalLinkClick(link.url)}
          />
        ))}

      {/* Rectangular Area Selection Overlay */}
      {isAreaTool && !isEditPdfMode && (
        <div
          className="area-capture-overlay"
          onPointerDown={handleAreaPointerDown}
          onPointerMove={handleAreaPointerMove}
          onPointerUp={handleAreaPointerUp}
        >
          {dragBox && (
            <div
              className="area-capture-box"
              style={{
                left: `${Math.min(dragBox.startX, dragBox.curX)}px`,
                top: `${Math.min(dragBox.startY, dragBox.curY)}px`,
                width: `${Math.abs(dragBox.curX - dragBox.startX)}px`,
                height: `${Math.abs(dragBox.curY - dragBox.startY)}px`,
              }}
            />
          )}
        </div>
      )}

      {/* Direct In-Place PDF Content Editor Overlay */}
      {isEditPdfMode && (
        <PdfEditOverlay
          pageNumber={pageNumber}
          pageWidthPx={dimensions.width}
          pageHeightPx={dimensions.height}
          baseWidthPt={isRotatedQuarter ? baseSize.height : baseSize.width}
          baseHeightPt={isRotatedQuarter ? baseSize.width : baseSize.height}
          scale={scale}
          textBlocks={editTextBlocks}
          tables={editTables}
          images={editImages}
          selectedBlockId={selectedEditBlockId}
          onSelectBlock={onSelectEditBlock}
          onUpdateBlock={onUpdateEditBlock}
          onUpdateTable={onUpdateEditTable}
          onDeleteTable={onDeleteEditTable}
          onUpdateImage={onUpdateEditImage}
          onDeleteImage={onDeleteEditImage}
        />
      )}
    </div>
  );
};

export const PdfViewerPane: React.FC<PdfViewerPaneProps> = ({
  tabs,
  activeTab,
  layoutMode,
  nightReading,
  annotations,
  sources,
  citationStyle,
  activePulse,
  scrollCommand,
  getEditorHeadings,
  onSelectTab,
  onCloseTab,
  onUpdateTab,
  onLayoutModeChange,
  onToggleNightReading,
  onOpenFilePicker,
  onOpenSamplePdf,
  onTransfer,
  onAddAnnotation,
  onSendToMatrix,
  onPinToBoard,
  matrixColumns,
  onLookupGlossary,
  onExternalLinkClick,
  onImportNonPdfToEditor,
  onApplyEditedPdf,
  editModeToggleNonce,
  onNotify,
}) => {
  const { t, locale, format } = useI18n();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const viewerSectionRef = useRef<HTMLElement | null>(null);
  const sanitizedHtmlRef = useRef<HTMLDivElement | null>(null);
  const editImageInputRef = useRef<HTMLInputElement | null>(null);

  const [isAreaTool, setIsAreaTool] = useState(false);
  const [isEditPdfMode, setIsEditPdfMode] = useState(false);
  const [editTextBlocks, setEditTextBlocks] = useState<EditablePdfTextBlock[]>([]);
  const [editTables, setEditTables] = useState<PdfTableOverlay[]>([]);
  const [editImages, setEditImages] = useState<PdfImageOverlay[]>([]);
  const [selectedEditBlockId, setSelectedEditBlockId] = useState<string | null>(null);
  const [loadedEditPages, setLoadedEditPages] = useState<Set<number>>(new Set());
  const [editBusy, setEditBusy] = useState(false);
  const [showPdfFindReplace, setShowPdfFindReplace] = useState(false);
  const [pdfFindQuery, setPdfFindQuery] = useState('');
  const [pdfReplaceText, setPdfReplaceText] = useState('');
  const [showAddTableBox, setShowAddTableBox] = useState(false);
  const [newTableRows, setNewTableRows] = useState(3);
  const [newTableCols, setNewTableCols] = useState(3);
  const [selectionState, setSelectionState] = useState<FloatingSelectionState | null>(null);
  const [areaCapture, setAreaCapture] = useState<AreaCaptureResult | null>(null);
  const [smartCleanEnabled, setSmartCleanEnabled] = useState(true);
  const [showCleanDiff, setShowCleanDiff] = useState(false);
  const [targetKind, setTargetKind] = useState<TransferTarget['kind']>('cursor');
  const [targetHeadingIndex, setTargetHeadingIndex] = useState(0);
  const [noteInputOpen, setNoteInputOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [matrixColPick, setMatrixColPick] = useState('findings');
  const [pageInput, setPageInput] = useState('1');

  useEffect(() => {
    if (activeTab) {
      setPageInput(String(activeTab.currentPage));
    }
  }, [activeTab?.docId, activeTab?.currentPage]);

  // Allow Top Menu "Edit PDF Content" to toggle Edit PDF mode cleanly
  const lastToggleNonceRef = useRef(editModeToggleNonce ?? 0);
  useEffect(() => {
    if (editModeToggleNonce && editModeToggleNonce !== lastToggleNonceRef.current && activeTab?.pdf) {
      lastToggleNonceRef.current = editModeToggleNonce;
      setIsEditPdfMode(true);
      setIsAreaTool(false);
      setSelectionState(null);
    }
  }, [editModeToggleNonce, activeTab?.pdf]);

  // Reset queued PDF edit state when switching PDF tabs or after a PDF reload
  useEffect(() => {
    setEditTextBlocks([]);
    setEditTables((prev) => {
      void prev;
      return [];
    });
    setEditImages((prev) => {
      prev.forEach((im) => {
        if (im.previewUrl) URL.revokeObjectURL(im.previewUrl);
      });
      return [];
    });
    setLoadedEditPages(new Set());
    setSelectedEditBlockId(null);
  }, [activeTab?.docId, activeTab?.fileHash]);

  // Lazily extract editable PDF text blocks for active page (±1 neighbor) when Edit PDF mode is on
  useEffect(() => {
    if (!isEditPdfMode || !activeTab?.pdf) return;
    let cancelled = false;
    const targets = [activeTab.currentPage, activeTab.currentPage + 1, activeTab.currentPage - 1].filter(
      (p) => p >= 1 && p <= activeTab.pdf!.numPages && !loadedEditPages.has(p),
    );
    if (targets.length === 0) return;

    (async () => {
      const newlyExtracted: EditablePdfTextBlock[] = [];
      const donePages: number[] = [];
      for (const p of targets) {
        try {
          const page = await activeTab.pdf!.proxy.getPage(p);
          if (cancelled) return;
          const blks = await extractEditablePdfBlocks(page, p);
          newlyExtracted.push(...blks);
          donePages.push(p);
        } catch {
          // Skip unreadable page
        }
      }
      if (cancelled || donePages.length === 0) return;
      setLoadedEditPages((prev) => {
        const next = new Set(prev);
        donePages.forEach((p) => next.add(p));
        return next;
      });
      setEditTextBlocks((prev) => {
        const existingIds = new Set(prev.map((b) => b.id));
        return [...prev, ...newlyExtracted.filter((b) => !existingIds.has(b.id))];
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [isEditPdfMode, activeTab?.pdf, activeTab?.currentPage, loadedEditPages]);

  const pendingPdfEditsCount = useMemo(
    () =>
      editTextBlocks.filter((b) => b.isNew || b.modified || b.deleted).length +
      editTables.length +
      editImages.length,
    [editTextBlocks, editTables.length, editImages.length],
  );

  const selectedEditBlock = useMemo(
    () => editTextBlocks.find((b) => b.id === selectedEditBlockId) ?? null,
    [editTextBlocks, selectedEditBlockId],
  );

  const handleAddPdfTextBlock = () => {
    if (!activeTab?.pdf) return;
    const id = `new_txt_${Date.now()}`;
    const newBlk: EditablePdfTextBlock = {
      id,
      pageNumber: activeTab.currentPage,
      originalText: '',
      text: t.pdfEditor.newTextDefault,
      pdfX: 72,
      pdfY: 660,
      pdfWidth: 240,
      pdfHeight: 20,
      normRect: { x: 0.12, y: 0.18, width: 0.42, height: 0.036 },
      fontSize: 12,
      bold: false,
      italic: false,
      colorHex: '#111827',
      align: 'left',
      isNew: true,
      modified: true,
    };
    setEditTextBlocks((prev) => [...prev, newBlk]);
    setSelectedEditBlockId(id);
  };

  const handleInsertPdfTable = () => {
    if (!activeTab?.pdf) return;
    const rCount = Math.max(2, Math.min(12, newTableRows));
    const cCount = Math.max(2, Math.min(8, newTableCols));
    const colPrefix = locale === 'tr-TR' ? 'Sütun' : 'Column';
    const rows = Array.from({ length: rCount }, (_, ri) =>
      Array.from({ length: cCount }, (_, ci) => (ri === 0 ? `${colPrefix} ${ci + 1}` : '')),
    );
    setEditTables((prev) => [
      ...prev,
      {
        id: `pdf_tbl_${Date.now()}`,
        pageNumber: activeTab.currentPage,
        normRect: { x: 0.1, y: 0.25, width: 0.8, height: 0.22 },
        rows,
      },
    ]);
    setShowAddTableBox(false);
  };

  const handleAddPdfImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeTab?.pdf) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isJpeg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
    const mimeType: 'image/png' | 'image/jpeg' = isJpeg ? 'image/jpeg' : 'image/png';
    const previewUrl = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
    setEditImages((prev) => [
      ...prev,
      {
        id: `pdf_img_${Date.now()}`,
        pageNumber: activeTab.currentPage,
        normRect: { x: 0.14, y: 0.24, width: 0.35, height: 0.22 },
        mimeType,
        bytes,
        previewUrl,
      },
    ]);
  };

  const handleApplyPdfContentEdits = async (downloadCopy = false) => {
    if (!activeTab?.pdf || pendingPdfEditsCount === 0) return;
    setEditBusy(true);
    try {
      const result = await applyPdfContentEdits(activeTab.bytes, {
        textBlocks: editTextBlocks,
        tables: editTables,
        images: editImages,
        allowVisualFallback: true,
      });
      const summary =
        result.fallbackEdits > 0
          ? format(t.pdfEditor.appliedWithFallback, {
              stream: result.trueStreamEdits,
              fallback: result.fallbackEdits,
              added: result.newObjectsAdded,
            })
          : format(t.pdfEditor.appliedTrueStream, {
              stream: result.trueStreamEdits,
              added: result.newObjectsAdded,
            });
      await onApplyEditedPdf(activeTab.docId, result.bytes, summary, downloadCopy);
      setIsEditPdfMode(false);
    } catch (err) {
      onNotify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setEditBusy(false);
    }
  };

  const handleFindReplaceAllInPdf = async () => {
    if (!activeTab?.pdf || !pdfFindQuery.trim()) return;
    setEditBusy(true);
    try {
      const query = pdfFindQuery.trim();
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, 'gi');
      const matchedBlocks: EditablePdfTextBlock[] = [];

      for (let p = 1; p <= activeTab.pdf.numPages; p++) {
        const page = await activeTab.pdf.proxy.getPage(p);
        const blocks = await extractEditablePdfBlocks(page, p);
        for (const blk of blocks) {
          if (re.test(blk.originalText)) {
            re.lastIndex = 0;
            const nextText = blk.originalText.replace(re, pdfReplaceText);
            if (nextText !== blk.originalText) {
              matchedBlocks.push({ ...blk, text: nextText, modified: true });
            }
          }
          re.lastIndex = 0;
        }
      }

      if (matchedBlocks.length === 0) {
        onNotify(t.pdfEditor.noMatchesFound);
        return;
      }

      const result = await applyPdfContentEdits(activeTab.bytes, {
        textBlocks: matchedBlocks,
        allowVisualFallback: true,
      });
      const summary =
        result.fallbackEdits > 0
          ? format(t.pdfEditor.appliedWithFallback, {
              stream: result.trueStreamEdits,
              fallback: result.fallbackEdits,
              added: result.newObjectsAdded,
            })
          : format(t.pdfEditor.appliedTrueStream, {
              stream: result.trueStreamEdits,
              added: result.newObjectsAdded,
            });
      await onApplyEditedPdf(activeTab.docId, result.bytes, summary, false);
      setShowPdfFindReplace(false);
      setIsEditPdfMode(false);
    } catch (err) {
      onNotify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setEditBusy(false);
    }
  };

  // Render sanitized HTML preview safely using native Sanitizer API / DOMPurify
  useEffect(() => {
    if (activeTab?.previewHtml && sanitizedHtmlRef.current) {
      safeRenderHtml(sanitizedHtmlRef.current, activeTab.previewHtml);
    }
  }, [activeTab?.docId, activeTab?.previewHtml]);

  // Scroll to target page on external command (Search, TOC, Bookmarks, Bidirectional Citation Jump!)
  useEffect(() => {
    if (!scrollCommand || !activeTab || scrollCommand.docId !== activeTab.docId) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const targetPage = Math.max(1, Math.min(activeTab.pdf?.numPages ?? 1, scrollCommand.pageNumber));
    onUpdateTab(activeTab.docId, { currentPage: targetPage });

    requestAnimationFrame(() => {
      const pageEl = container.querySelector(`[data-pdf-page="${targetPage}"]`);
      if (pageEl) {
        pageEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }, [scrollCommand]);

  // Capture text selection inside PDF viewer or text preview to show Floating Quick-Action Menu
  const handleContainerMouseUp = () => {
    if (isAreaTool || !activeTab) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      return;
    }
    const rawText = sel.toString().trim();
    if (rawText.length < 1) return;

    const anchorNode = sel.anchorNode;
    if (!anchorNode || !scrollContainerRef.current?.contains(anchorNode)) return;

    const anchorEl = anchorNode.nodeType === Node.ELEMENT_NODE ? (anchorNode as Element) : anchorNode.parentElement;
    const pageWrapper = anchorEl?.closest('[data-pdf-page]') as HTMLElement | null;
    const pageNumber = pageWrapper ? Number(pageWrapper.dataset.pdfPage) || activeTab.currentPage : activeTab.currentPage;

    const range = sel.getRangeAt(0);
    const bounding = range.getBoundingClientRect();
    const rects: NormalizedRect[] = [];

    if (pageWrapper) {
      const pageBox = pageWrapper.getBoundingClientRect();
      for (const r of Array.from(range.getClientRects())) {
        if (r.width < 1 || r.height < 1) continue;
        rects.push({
          x: Math.max(0, (r.left - pageBox.left) / pageBox.width),
          y: Math.max(0, (r.top - pageBox.top) / pageBox.height),
          width: Math.min(1, r.width / pageBox.width),
          height: Math.min(1, r.height / pageBox.height),
        });
      }
    }

    const menuX = Math.max(12, Math.min(window.innerWidth - 540, bounding.left));
    const spaceBelow = window.innerHeight - bounding.bottom;
    const menuY =
      spaceBelow >= 210
        ? Math.min(window.innerHeight - 200, bounding.bottom + 10)
        : Math.max(48, bounding.top - 175);

    setSelectionState({
      rawText,
      pageNumber,
      rects: rects.length > 0 ? rects : [{ x: 0.08, y: 0.1, width: 0.84, height: 0.05 }],
      x: menuX,
      y: menuY,
    });
    setNoteInputOpen(false);
    setShowCleanDiff(false);
  };

  const cleanResult = useMemo(
    () => (selectionState ? cleanPdfText(selectionState.rawText) : null),
    [selectionState],
  );

  const effectiveSelectedText = selectionState
    ? smartCleanEnabled && cleanResult
      ? cleanResult.cleaned
      : selectionState.rawText
    : '';

  const activeSourceRecord = useMemo(() => {
    if (!activeTab) return undefined;
    return sources.find(
      (s) => (s.fileHash && s.fileHash === activeTab.fileHash) || s.fileName === activeTab.name,
    );
  }, [activeTab, sources]);

  const buildSourceLink = (pageNumber: number, rects: NormalizedRect[], quoteText: string): SourceLinkPayload => {
    const printedPageLabel = activeTab?.pdf?.pageLabels?.[pageNumber - 1];
    const citationLabel = formatInlineCitation(
      activeSourceRecord ?? { fileName: activeTab?.name ?? 'document.pdf', authors: [] },
      pageNumber,
      printedPageLabel,
      citationStyle,
      locale,
    );
    return {
      sourceDocId: activeTab?.docId ?? '',
      sourceDocName: activeTab?.name ?? 'document.pdf',
      fileHash: activeTab?.fileHash ?? '',
      pageNumber,
      printedPageLabel,
      rects,
      quoteText,
      transferredAt: Date.now(),
      citationId: activeSourceRecord?.id,
      citationLabel,
    };
  };

  const buildTarget = (): TransferTarget => {
    if (targetKind === 'heading') {
      return { kind: 'heading', headingIndex: targetHeadingIndex };
    }
    return { kind: targetKind };
  };

  const handleTransferSelection = (mode: 'plain' | 'with-source' | 'quote' | 'footnote') => {
    if (!selectionState || !activeTab) return;
    const text = effectiveSelectedText;
    onTransfer({
      mode,
      text,
      sourceLink: buildSourceLink(selectionState.pageNumber, selectionState.rects, text),
      target: buildTarget(),
    });
    setSelectionState(null);
    window.getSelection()?.removeAllRanges();
  };

  const handleCopyText = async (plain: boolean) => {
    if (!selectionState) return;
    const text = plain ? effectiveSelectedText : selectionState.rawText;
    try {
      await navigator.clipboard.writeText(text);
      onNotify(t.common.copied);
    } catch {
      onNotify(t.common.error);
    }
    setSelectionState(null);
  };

  const handleHighlightSelection = (color: AnnotationColor, withNote = false) => {
    if (!selectionState || !activeTab) return;
    onAddAnnotation({
      docId: activeTab.docId,
      docName: activeTab.name,
      pageNumber: selectionState.pageNumber,
      type: withNote ? 'note' : 'highlight',
      color,
      selectedText: effectiveSelectedText,
      noteText: withNote ? noteText.trim() : '',
      rects: selectionState.rects,
    });
    setNoteText('');
    setNoteInputOpen(false);
    setSelectionState(null);
    window.getSelection()?.removeAllRanges();
  };

  const handleReadAloud = () => {
    if (!effectiveSelectedText || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(effectiveSelectedText);
    utter.lang = locale;
    window.speechSynthesis.speak(utter);
    onNotify(t.selectionMenu.readAloud);
  };

  const handleVisiblePage = useCallback(
    (pageNum: number) => {
      if (activeTab && activeTab.currentPage !== pageNum) {
        onUpdateTab(activeTab.docId, { currentPage: pageNum });
      }
    },
    [activeTab?.docId, activeTab?.currentPage, onUpdateTab],
  );

  // Accurate visible-viewport currentPage tracker (strictly measures visible overlap, never ±900px preload buffer)
  const scrollRafRef = useRef<number | null>(null);
  const handleScrollContainerScroll = useCallback(() => {
    if (!activeTab?.pdf || layoutMode !== 'continuous') return;
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const container = scrollContainerRef.current;
      if (!container) return;
      const containerRect = container.getBoundingClientRect();
      let bestPage = activeTab.currentPage;
      let bestOverlap = -1;

      const pageNodes = container.querySelectorAll<HTMLElement>('[data-pdf-page]');
      for (const el of pageNodes) {
        const r = el.getBoundingClientRect();
        const overlap = Math.min(r.bottom, containerRect.bottom) - Math.max(r.top, containerRect.top);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          const num = Number(el.dataset.pdfPage);
          if (num >= 1) bestPage = num;
        }
      }
      if (bestOverlap > 0 && bestPage !== activeTab.currentPage) {
        onUpdateTab(activeTab.docId, { currentPage: bestPage });
      }
    });
  }, [activeTab?.docId, activeTab?.currentPage, activeTab?.pdf, layoutMode, onUpdateTab]);

  const jumpToPage = (target: number) => {
    if (!activeTab?.pdf) return;
    const clamped = Math.max(1, Math.min(activeTab.pdf.numPages, target));
    onUpdateTab(activeTab.docId, { currentPage: clamped });
    const el = scrollContainerRef.current?.querySelector(`[data-pdf-page="${clamped}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const autoFittedTabsRef = useRef<Set<string>>(new Set());

  const computeFitWidth = useCallback(async (tab: OpenDocumentTab): Promise<number | null> => {
    if (!tab.pdf || !scrollContainerRef.current) return null;
    try {
      const page = await tab.pdf.proxy.getPage(Math.max(1, Math.min(tab.pdf.numPages, tab.currentPage)));
      const vp = page.getViewport({ scale: 1, rotation: tab.rotation });
      const available = Math.max(280, scrollContainerRef.current.clientWidth - 48);
      return Number(Math.max(0.4, Math.min(3, available / vp.width)).toFixed(2));
    } catch {
      return null;
    }
  }, []);

  // Auto-fit newly opened PDFs cleanly to actual center pane width so pages never open clipped
  useEffect(() => {
    if (!activeTab?.pdf) return;
    if (autoFittedTabsRef.current.has(activeTab.docId)) return;
    autoFittedTabsRef.current.add(activeTab.docId);
    let cancelled = false;
    requestAnimationFrame(() => {
      void computeFitWidth(activeTab).then((fit) => {
        if (!cancelled && fit !== null) {
          const comfortable = Number(Math.min(1.25, fit).toFixed(2));
          if (Math.abs(comfortable - activeTab.zoom) >= 0.03) {
            onUpdateTab(activeTab.docId, { zoom: comfortable });
          }
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab?.docId, activeTab?.pdf, computeFitWidth, onUpdateTab]);

  const fitWidth = () => {
    if (!activeTab?.pdf) return;
    void computeFitWidth(activeTab).then((nextZoom) => {
      if (nextZoom !== null) {
        onUpdateTab(activeTab.docId, { zoom: nextZoom });
      }
    });
  };

  const fitPage = () => {
    if (!activeTab?.pdf || !scrollContainerRef.current) return;
    const container = scrollContainerRef.current;
    void activeTab.pdf.proxy
      .getPage(Math.max(1, Math.min(activeTab.pdf.numPages, activeTab.currentPage)))
      .then((page) => {
        const vp = page.getViewport({ scale: 1, rotation: activeTab.rotation });
        const availH = Math.max(260, container.clientHeight - 44);
        const availW = Math.max(260, container.clientWidth - 48);
        const nextZoom = Number(Math.max(0.4, Math.min(3, Math.min(availH / vp.height, availW / vp.width))).toFixed(2));
        onUpdateTab(activeTab.docId, { zoom: nextZoom });
      })
      .catch(() => undefined);
  };

  const toggleFullscreen = async () => {
    const el = viewerSectionRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore if blocked by browser policy
    }
  };

  const totalPages = activeTab?.pdf?.numPages ?? 0;
  const visiblePageNumbers = useMemo(() => {
    if (!activeTab?.pdf) return [];
    if (layoutMode === 'single') {
      return [activeTab.currentPage];
    }
    if (layoutMode === 'two-page') {
      const first = activeTab.currentPage % 2 === 0 ? Math.max(1, activeTab.currentPage - 1) : activeTab.currentPage;
      return first + 1 <= totalPages ? [first, first + 1] : [first];
    }
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }, [activeTab?.pdf, activeTab?.currentPage, layoutMode, totalPages]);

  const editorHeadings = selectionState ? getEditorHeadings() : [];

  return (
    <main id="studio-main-viewer" ref={viewerSectionRef} className="center-pane" tabIndex={-1}>
      {/* Document Tabs Bar */}
      {tabs.length > 0 && (
        <div className="doc-tabs" role="tablist" aria-label="Open documents">
          {tabs.map((tab) => (
            <div
              key={tab.docId}
              role="tab"
              aria-selected={activeTab?.docId === tab.docId}
              className={`doc-tab ${activeTab?.docId === tab.docId ? 'active' : ''}`}
            >
              <button
                type="button"
                onClick={() => onSelectTab(tab.docId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'transparent',
                  border: 0,
                  padding: 0,
                  minInlineSize: 0,
                  flex: 1,
                }}
              >
                <FileText size={13} aria-hidden="true" />
                <span className="doc-tab-title" title={tab.name}>
                  {tab.name}
                </span>
              </button>
              <button
                type="button"
                className="btn-icon"
                style={{ minBlockSize: '20px', minInlineSize: '20px', padding: '2px' }}
                aria-label={`${t.common.close} ${tab.name}`}
                onClick={() => onCloseTab(tab.docId)}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn-icon"
            title={t.menu.openFiles}
            aria-label={t.menu.openFiles}
            onClick={onOpenFilePicker}
          >
            <FilePlus2 size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* PDF Viewer Controls Toolbar */}
      {activeTab?.pdf && (
        <div className="viewer-toolbar" role="toolbar" aria-label="PDF Viewer Controls">
          <div className="toolbar-group">
            <button
              type="button"
              className="btn-icon"
              aria-label="Previous Page"
              disabled={activeTab.currentPage <= 1}
              onClick={() => jumpToPage(activeTab.currentPage - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <input
              type="number"
              min={1}
              max={totalPages}
              aria-label={t.common.page}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => jumpToPage(Number(pageInput) || 1)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') jumpToPage(Number(pageInput) || 1);
              }}
              style={{ width: '50px', padding: '2px 6px', textAlign: 'center' }}
            />
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>/ {totalPages}</span>
            <button
              type="button"
              className="btn-icon"
              aria-label="Next Page"
              disabled={activeTab.currentPage >= totalPages}
              onClick={() => jumpToPage(activeTab.currentPage + 1)}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="toolbar-group">
            <button
              type="button"
              className="btn-icon"
              title={t.menu.zoomOut}
              aria-label={t.menu.zoomOut}
              onClick={() =>
                onUpdateTab(activeTab.docId, {
                  zoom: Number(Math.max(0.4, activeTab.zoom - 0.15).toFixed(2)),
                })
              }
            >
              <ZoomOut size={15} aria-hidden="true" />
            </button>
            <span style={{ minInlineSize: '46px', textAlign: 'center', fontWeight: 600 }}>
              {Math.round(activeTab.zoom * 100)}%
            </span>
            <button
              type="button"
              className="btn-icon"
              title={t.menu.zoomIn}
              aria-label={t.menu.zoomIn}
              onClick={() =>
                onUpdateTab(activeTab.docId, {
                  zoom: Number(Math.min(3, activeTab.zoom + 0.15).toFixed(2)),
                })
              }
            >
              <ZoomIn size={15} aria-hidden="true" />
            </button>
            <button type="button" className="btn-pill" onClick={fitWidth}>
              {t.menu.fitWidth}
            </button>
            <button type="button" className="btn-pill" onClick={fitPage}>
              {t.menu.fitPage}
            </button>
          </div>

          <div className="toolbar-group">
            <button
              type="button"
              className="btn-icon"
              title={t.menu.continuousScroll}
              aria-label={t.menu.continuousScroll}
              aria-pressed={layoutMode === 'continuous'}
              onClick={() => onLayoutModeChange('continuous')}
            >
              <ScrollText size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn-icon"
              title={t.menu.singlePage}
              aria-label={t.menu.singlePage}
              aria-pressed={layoutMode === 'single'}
              onClick={() => onLayoutModeChange('single')}
            >
              <FileText size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn-icon"
              title={t.menu.twoPage}
              aria-label={t.menu.twoPage}
              aria-pressed={layoutMode === 'two-page'}
              onClick={() => onLayoutModeChange('two-page')}
            >
              <Columns2 size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn-icon"
              title={t.menu.rotateRight}
              aria-label={t.menu.rotateRight}
              onClick={() => onUpdateTab(activeTab.docId, { rotation: (activeTab.rotation + 90) % 360 })}
            >
              <RotateCw size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn-icon"
              title={t.menu.nightReading}
              aria-label={t.menu.nightReading}
              aria-pressed={nightReading}
              onClick={onToggleNightReading}
            >
              <Moon size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn-icon"
              title={t.menu.presentationMode}
              aria-label={t.menu.presentationMode}
              onClick={toggleFullscreen}
            >
              <Maximize size={15} aria-hidden="true" />
            </button>

            <span className="ribbon-divider" aria-hidden="true" />

            <button
              type="button"
              className={`btn-pill ${!isAreaTool && !isEditPdfMode ? 'active' : ''}`}
              aria-pressed={!isAreaTool && !isEditPdfMode}
              onClick={() => {
                setIsAreaTool(false);
                setIsEditPdfMode(false);
                setAreaCapture(null);
              }}
            >
              <MousePointer size={13} aria-hidden="true" />
              {t.viewer.selectTextTool}
            </button>
            <button
              type="button"
              className={`btn-pill ${isAreaTool ? 'active' : ''}`}
              aria-pressed={isAreaTool}
              onClick={() => {
                setIsAreaTool((v) => !v);
                setIsEditPdfMode(false);
                setSelectionState(null);
              }}
            >
              <Crop size={13} aria-hidden="true" />
              {t.viewer.areaCaptureTool}
            </button>
            <button
              type="button"
              className={isEditPdfMode ? 'btn-primary' : 'btn-pill'}
              aria-pressed={isEditPdfMode}
              onClick={() => {
                setIsEditPdfMode((v) => !v);
                setIsAreaTool(false);
                setAreaCapture(null);
                setSelectionState(null);
              }}
            >
              <Edit3 size={13} aria-hidden="true" />
              {isEditPdfMode ? t.pdfEditor.exitEditMode : t.pdfEditor.editPdfBtn}
            </button>
          </div>
        </div>
      )}

      {/* Direct In-Place PDF Editing Ribbon */}
      {activeTab?.pdf && isEditPdfMode && (
        <div className="pdf-edit-ribbon" role="toolbar" aria-label={t.pdfEditor.editPdfBtn}>
          <input
            ref={editImageInputRef}
            type="file"
            accept="image/png,image/jpeg"
            hidden
            onChange={(e) => void handleAddPdfImageSelected(e)}
          />
          <button type="button" className="btn-pill" onClick={handleAddPdfTextBlock}>
            <Type size={13} aria-hidden="true" /> {t.pdfEditor.addText}
          </button>
          <button type="button" className="btn-pill" onClick={() => setShowAddTableBox((v) => !v)}>
            <TableIcon size={13} aria-hidden="true" /> {t.pdfEditor.addTable}
          </button>
          <button type="button" className="btn-pill" onClick={() => editImageInputRef.current?.click()}>
            <ImagePlus size={13} aria-hidden="true" /> {t.pdfEditor.addImage}
          </button>
          <button type="button" className="btn-pill" onClick={() => setShowPdfFindReplace((v) => !v)}>
            <Replace size={13} aria-hidden="true" /> {t.pdfEditor.findReplace}
          </button>

          {selectedEditBlock && !selectedEditBlock.deleted && (
            <>
              <span className="ribbon-divider" aria-hidden="true" />
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span>{t.pdfEditor.fontSize}</span>
                <input
                  type="number"
                  min={6}
                  max={72}
                  value={Math.round(selectedEditBlock.fontSize)}
                  onChange={(e) =>
                    setEditTextBlocks((prev) =>
                      prev.map((b) =>
                        b.id === selectedEditBlock.id
                          ? { ...b, fontSize: Math.max(6, Math.min(72, Number(e.target.value) || 11)), modified: true }
                          : b,
                      ),
                    )
                  }
                  style={{ width: '50px', padding: '2px 4px' }}
                />
              </label>
              <button
                type="button"
                className={`btn-icon ${selectedEditBlock.bold ? 'active' : ''}`}
                aria-label={t.pdfEditor.bold}
                aria-pressed={selectedEditBlock.bold}
                onClick={() =>
                  setEditTextBlocks((prev) =>
                    prev.map((b) =>
                      b.id === selectedEditBlock.id ? { ...b, bold: !b.bold, modified: true } : b,
                    ),
                  )
                }
              >
                <Bold size={13} aria-hidden="true" />
              </button>
              <input
                type="color"
                aria-label={t.pdfEditor.color}
                value={selectedEditBlock.colorHex}
                onChange={(e) =>
                  setEditTextBlocks((prev) =>
                    prev.map((b) =>
                      b.id === selectedEditBlock.id ? { ...b, colorHex: e.target.value, modified: true } : b,
                    ),
                  )
                }
                style={{ width: '28px', height: '26px', padding: '1px', cursor: 'pointer' }}
              />
            </>
          )}

          <div style={{ marginInlineStart: 'auto', display: 'inline-flex', gap: '6px', flexWrap: 'wrap' }}>
            {pendingPdfEditsCount > 0 && (
              <button
                type="button"
                className="btn-pill"
                disabled={editBusy}
                onClick={() => {
                  setEditTextBlocks((prev) =>
                    prev
                      .filter((b) => !b.isNew)
                      .map((b) => ({
                        ...b,
                        text: b.originalText,
                        pdfX: b.origPdfX ?? b.pdfX,
                        pdfY: b.origPdfY ?? b.pdfY,
                        modified: false,
                        deleted: false,
                      })),
                  );
                  setEditTables([]);
                  setEditImages([]);
                  setSelectedEditBlockId(null);
                }}
              >
                {t.pdfEditor.discardEdits}
              </button>
            )}
            <button
              type="button"
              className="btn-primary"
              disabled={editBusy || pendingPdfEditsCount === 0}
              onClick={() => void handleApplyPdfContentEdits(false)}
            >
              <Check size={13} aria-hidden="true" /> {t.pdfEditor.applyEdits} ({pendingPdfEditsCount})
            </button>
            <button
              type="button"
              className="btn-pill"
              disabled={editBusy || pendingPdfEditsCount === 0}
              onClick={() => void handleApplyPdfContentEdits(true)}
            >
              <Download size={13} aria-hidden="true" /> {t.pdfEditor.applyAndDownload}
            </button>
          </div>

          <div style={{ flexBasis: '100%', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
            {t.pdfEditor.clickToEditHint}
          </div>

          {showAddTableBox && (
            <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                {t.pdfEditor.tableRows}
                <input
                  type="number"
                  min={2}
                  max={12}
                  value={newTableRows}
                  onChange={(e) => setNewTableRows(Number(e.target.value) || 3)}
                  style={{ width: '52px', padding: '2px 4px' }}
                />
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                {t.pdfEditor.tableCols}
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={newTableCols}
                  onChange={(e) => setNewTableCols(Number(e.target.value) || 3)}
                  style={{ width: '52px', padding: '2px 4px' }}
                />
              </label>
              <button type="button" className="btn-primary" onClick={handleInsertPdfTable}>
                {t.pdfEditor.insertTableBtn}
              </button>
            </div>
          )}

          {showPdfFindReplace && (
            <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <input
                type="text"
                aria-label={t.pdfEditor.findPlaceholder}
                placeholder={t.pdfEditor.findPlaceholder}
                value={pdfFindQuery}
                onChange={(e) => setPdfFindQuery(e.target.value)}
                style={{ flex: 1, minInlineSize: '140px', padding: '4px 8px' }}
              />
              <input
                type="text"
                aria-label={t.pdfEditor.replacePlaceholder}
                placeholder={t.pdfEditor.replacePlaceholder}
                value={pdfReplaceText}
                onChange={(e) => setPdfReplaceText(e.target.value)}
                style={{ flex: 1, minInlineSize: '140px', padding: '4px 8px' }}
              />
              <button
                type="button"
                className="btn-primary"
                disabled={editBusy || !pdfFindQuery.trim()}
                onClick={() => void handleFindReplaceAllInPdf()}
              >
                {t.pdfEditor.replaceAllInPdf}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content Area */}
      <div
        ref={scrollContainerRef}
        className={`pdf-scroll-container ${layoutMode === 'two-page' ? 'two-page' : ''}`}
        onMouseUp={handleContainerMouseUp}
        onScroll={handleScrollContainerScroll}
      >
        {!activeTab && (
          <div className="dropzone-empty">
            <BookOpen size={42} color="var(--accent)" aria-hidden="true" />
            <h1 style={{ margin: 0, fontSize: '19px' }}>{t.viewer.dropZoneTitle}</h1>
            <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {t.viewer.dropZoneSubtitle}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center', marginTop: '8px' }}>
              <button type="button" className="btn-primary" onClick={onOpenFilePicker}>
                <Upload size={15} aria-hidden="true" />
                {t.viewer.chooseFiles}
              </button>
              <button type="button" className="btn-pill" onClick={onOpenSamplePdf}>
                <Sparkles size={15} aria-hidden="true" />
                {t.viewer.openDemoDoc}
              </button>
            </div>
          </div>
        )}

        {/* PDF Pages */}
        {activeTab?.pdf &&
          visiblePageNumbers.map((pageNum) => (
            <PdfPageCanvas
              key={`${activeTab.docId}-${pageNum}`}
              tab={activeTab}
              pageNumber={pageNum}
              scale={activeTab.zoom}
              rotation={activeTab.rotation}
              nightReading={nightReading}
              isAreaTool={isAreaTool}
              isEditPdfMode={isEditPdfMode}
              editTextBlocks={editTextBlocks}
              editTables={editTables}
              editImages={editImages}
              selectedEditBlockId={selectedEditBlockId}
              onSelectEditBlock={setSelectedEditBlockId}
              onUpdateEditBlock={(id, patch) =>
                setEditTextBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)))
              }
              onUpdateEditTable={(id, updater) =>
                setEditTables((prev) => prev.map((tb) => (tb.id === id ? updater(tb) : tb)))
              }
              onDeleteEditTable={(id) => setEditTables((prev) => prev.filter((tb) => tb.id !== id))}
              onUpdateEditImage={(id, updater) =>
                setEditImages((prev) => prev.map((im) => (im.id === id ? updater(im) : im)))
              }
              onDeleteEditImage={(id) =>
                setEditImages((prev) => {
                  const target = prev.find((x) => x.id === id);
                  if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
                  return prev.filter((x) => x.id !== id);
                })
              }
              scrollRootRef={scrollContainerRef}
              pageAnnotations={annotations.filter((a) => a.docId === activeTab.docId && a.pageNumber === pageNum)}
              pulseRects={
                activePulse && activePulse.docId === activeTab.docId && activePulse.pageNumber === pageNum
                  ? activePulse.rects
                  : null
              }
              onVisible={handleVisiblePage}
              onExternalLinkClick={onExternalLinkClick}
              onAreaCaptured={setAreaCapture}
            />
          ))}

        {/* Non-PDF Preview Tab (Image / Markdown / TXT / Sanitized HTML / DOCX preview) */}
        {activeTab && !activeTab.pdf && (
          <div
            className="editor-paper"
            style={{ width: '100%', maxInlineSize: '820px', minBlockSize: '420px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <span className="badge">{activeTab.formatId.toUpperCase()}</span>
              <button type="button" className="btn-primary" onClick={() => onImportNonPdfToEditor(activeTab)}>
                <ArrowRight size={14} aria-hidden="true" />
                {t.selectionMenu.transferToEditor}
              </button>
            </div>
            {activeTab.previewImageUrl && (
              <img
                src={activeTab.previewImageUrl}
                alt={activeTab.name}
                style={{ maxInlineSize: '100%', height: 'auto', display: 'block', margin: '0 auto' }}
              />
            )}
            {activeTab.previewHtml && <div ref={sanitizedHtmlRef} />}
            {activeTab.previewText && !activeTab.previewHtml && (
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', lineHeight: 1.6 }}>
                {activeTab.previewText}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Floating Quick-Action Selection Menu (Section 9 Core Differentiator!) */}
      {selectionState && activeTab && (
        <div
          className="selection-popover"
          role="dialog"
          aria-label={t.selectionMenu.transferToEditor}
          style={{ left: `${selectionState.x}px`, top: `${selectionState.y}px` }}
        >
          <div className="selection-popover-row">
            <button
              type="button"
              className="btn-primary"
              onClick={() => handleTransferSelection('with-source')}
            >
              <ArrowRight size={14} aria-hidden="true" />
              {t.selectionMenu.transferWithSource}
            </button>
            <button type="button" className="btn-pill" onClick={() => handleTransferSelection('plain')}>
              {t.selectionMenu.transferToEditor}
            </button>
            <button type="button" className="btn-pill" onClick={() => handleTransferSelection('quote')}>
              <Quote size={13} aria-hidden="true" />
              {t.selectionMenu.transferAsQuote}
            </button>
            <button type="button" className="btn-pill" onClick={() => handleTransferSelection('footnote')}>
              {t.selectionMenu.transferAsFootnote}
            </button>
            <button
              type="button"
              className="btn-icon"
              aria-label={t.common.close}
              style={{ marginInlineStart: 'auto' }}
              onClick={() => setSelectionState(null)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="selection-popover-row">
            <button type="button" className="btn-pill" onClick={() => handleCopyText(true)}>
              <Copy size={13} aria-hidden="true" />
              {t.selectionMenu.copyPlain}
            </button>
            <button type="button" className="btn-pill" onClick={() => setNoteInputOpen((v) => !v)}>
              <StickyNote size={13} aria-hidden="true" />
              {t.selectionMenu.addNote}
            </button>
            <button
              type="button"
              className="btn-pill"
              onClick={() => {
                onLookupGlossary(effectiveSelectedText, activeTab.name, selectionState.pageNumber);
                setSelectionState(null);
              }}
            >
              <BookOpen size={13} aria-hidden="true" />
              {t.selectionMenu.lookupGlossary}
            </button>
            <button type="button" className="btn-pill" onClick={handleReadAloud}>
              <Volume2 size={13} aria-hidden="true" />
              {t.selectionMenu.readAloud}
            </button>
            <button
              type="button"
              className="btn-pill"
              onClick={() => {
                const link = buildSourceLink(selectionState.pageNumber, selectionState.rects, effectiveSelectedText);
                onPinToBoard(effectiveSelectedText, link);
                setSelectionState(null);
              }}
            >
              {t.selectionMenu.pinToBoard}
            </button>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <select
                aria-label={t.selectionMenu.sendToMatrix}
                value={matrixColPick}
                onChange={(e) => setMatrixColPick(e.target.value)}
                style={{ maxInlineSize: '120px', padding: '2px 4px', fontSize: '11.5px' }}
              >
                {matrixColumns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-pill"
                onClick={() => {
                  const link = buildSourceLink(selectionState.pageNumber, selectionState.rects, effectiveSelectedText);
                  onSendToMatrix(effectiveSelectedText, link, matrixColPick);
                  setSelectionState(null);
                }}
              >
                {t.selectionMenu.sendToMatrix}
              </button>
            </div>

            {/* 5 Highlight Color Swatches */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginInlineStart: '4px' }}>
              <Highlighter size={13} aria-hidden="true" />
              {(['yellow', 'green', 'blue', 'pink', 'orange'] as AnnotationColor[]).map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`color-dot ${color}`}
                  aria-label={`${t.selectionMenu.highlight} (${color})`}
                  onClick={() => handleHighlightSelection(color, false)}
                />
              ))}
            </div>
          </div>

          {/* Insert Target Selector & Smart Text Cleaning Toggle */}
          <div className="selection-popover-row" style={{ fontSize: '12px' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              {t.selectionMenu.targetLocation}:
              <select
                value={targetKind}
                onChange={(e) => setTargetKind(e.target.value as TransferTarget['kind'])}
              >
                <option value="cursor">{t.selectionMenu.targetCursor}</option>
                <option value="end">{t.selectionMenu.targetEnd}</option>
                <option value="start">{t.selectionMenu.targetStart}</option>
                <option value="heading">{t.selectionMenu.targetHeading}</option>
                <option value="new-doc">{t.selectionMenu.targetNewDoc}</option>
              </select>
            </label>

            {targetKind === 'heading' && (
              <select
                aria-label={t.selectionMenu.targetHeading}
                value={targetHeadingIndex}
                onChange={(e) => setTargetHeadingIndex(Number(e.target.value))}
              >
                {editorHeadings.length === 0 ? (
                  <option value={0}>{t.selectionMenu.noHeadingFound}</option>
                ) : (
                  editorHeadings.map((h) => (
                    <option key={h.index} value={h.index}>
                      {`H${h.level}: ${h.text.slice(0, 32)}`}
                    </option>
                  ))
                )}
              </select>
            )}

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginInlineStart: 'auto' }}>
              <input
                type="checkbox"
                checked={smartCleanEnabled}
                onChange={(e) => setSmartCleanEnabled(e.target.checked)}
              />
              {t.selectionMenu.smartCleanEnabled}
            </label>

            <button
              type="button"
              className="btn-pill"
              onClick={() => setShowCleanDiff((v) => !v)}
            >
              {t.selectionMenu.compareClean}
            </button>
          </div>

          {showCleanDiff && cleanResult && (
            <div className="clean-diff-grid">
              <div>
                <strong>{t.selectionMenu.originalText}</strong>
                <pre style={{ whiteSpace: 'pre-wrap', margin: '4px 0 0', fontFamily: 'inherit' }}>
                  {cleanResult.original}
                </pre>
              </div>
              <div>
                <strong>
                  {t.selectionMenu.cleanedText} ({cleanResult.stats.hyphensRejoined} hyphen,{' '}
                  {cleanResult.stats.lineBreaksRemoved} wrap)
                </strong>
                <pre style={{ whiteSpace: 'pre-wrap', margin: '4px 0 0', fontFamily: 'inherit' }}>
                  {cleanResult.cleaned}
                </pre>
              </div>
            </div>
          )}

          {noteInputOpen && (
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                type="text"
                style={{ flex: 1, padding: '5px 8px' }}
                placeholder={t.selectionMenu.notePlaceholder}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
              />
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleHighlightSelection('yellow', true)}
              >
                {t.common.save}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Area / Table Capture Action Popover */}
      {areaCapture && activeTab && (
        <div
          className="selection-popover"
          role="dialog"
          aria-label={t.viewer.areaCaptureTool}
          style={{
            left: `${Math.max(12, Math.min(window.innerWidth - 360, areaCapture.screenX))}px`,
            top: `${Math.max(48, Math.min(window.innerHeight - 240, areaCapture.screenY))}px`,
          }}
        >
          <img
            src={areaCapture.imageDataUrl}
            alt="Captured PDF region preview"
            style={{ maxInlineSize: '300px', maxBlockSize: '120px', objectFit: 'contain', border: '1px solid var(--border-subtle)' }}
          />
          <div className="selection-popover-row">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onTransfer({
                  mode: 'image',
                  imageDataUrl: areaCapture.imageDataUrl,
                  sourceLink: buildSourceLink(
                    areaCapture.pageNumber,
                    [areaCapture.rect],
                    areaCapture.assembledText || `[Image Capture, p. ${areaCapture.pageNumber}]`,
                  ),
                  target: { kind: 'cursor' },
                });
                setAreaCapture(null);
              }}
            >
              {t.viewer.areaCaptureAsImage}
            </button>
            {areaCapture.tableRows.length > 0 && (
              <button
                type="button"
                className="btn-pill"
                onClick={() => {
                  onTransfer({
                    mode: 'table',
                    tableRows: areaCapture.tableRows,
                    sourceLink: buildSourceLink(
                      areaCapture.pageNumber,
                      [areaCapture.rect],
                      `[Table ${areaCapture.tableRows.length}×${areaCapture.tableRows[0]?.length ?? 1}]`,
                    ),
                    target: { kind: 'cursor' },
                  });
                  setAreaCapture(null);
                }}
              >
                <TableIcon size={13} aria-hidden="true" />
                {t.viewer.areaCaptureAsTable} ({areaCapture.tableRows.length}×{areaCapture.tableRows[0]?.length ?? 1})
              </button>
            )}
            <button type="button" className="btn-pill" onClick={() => setAreaCapture(null)}>
              {t.common.cancel}
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
