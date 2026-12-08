import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import { BRAND } from '../config/brand';
import { I18nProvider, useI18n, type LocaleCode } from '../i18n';
import { platformAdapter } from '../platform/adapter';
import { formatRegistry } from '../core/formats/registry';
import {
  exportEditorToEpub,
  exportEditorToOdt,
  exportEditorToRtf,
  importEpubReadable,
  importOdtEditable,
  importPptxReadable,
  importXlsxEditable,
  parseDelimitedTable,
  registerExtendedFormatAdapters,
} from '../core/formats/extendedCodecs';
import { exportEditorToUdf, importUdfEditable } from '../core/formats/udfCodec';
import { loadPdfFromBytes } from '../core/pdf/pdfViewerEngine';
import { generateSampleAcademicPdf, sanitizePdfMetadataAndActions } from '../core/pdf/pdfTools';
import {
  detectDuplicateSource,
  exportToBibtex,
  exportToCslJson,
  exportToRis,
  extractBibliographicHeuristics,
  parseBibtex,
  parseCslJson,
  parseRis,
} from '../core/research/citationEngine';
import { exportVocabularyToAnkiTsv, exportVocabularyToCsv } from '../core/research/glossary';
import { exportEditorToDocx, importDocxEditable, type ConversionReport } from '../core/docx/docxCodec';
import {
  exportAnnotationsToMarkdown,
  exportEditorToMarkdown,
  exportEditorToPlainText,
  exportEditorToStandaloneHtml,
  exportEditorToUnicodePdf,
} from '../core/export/documentExporters';
import { sanitizeHtmlToString, sanitizeSvgToString } from '../core/security/htmlSanitizer';
import { validateSafeExternalUrl } from '../core/security/urlGuard';
import {
  clearIndexedLocalDocuments,
  createId,
  createWorkspace,
  deleteAnnotation,
  deleteBookmark,
  deleteCitation,
  deleteVocabularyCard,
  emptyWorkspaceTrash,
  ensureDefaultWorkspace,
  exportWorkspaceArchive,
  getSourceBlob,
  importWorkspaceArchive,
  listAnnotations,
  listBookmarks,
  listCitations,
  listDocumentSnapshots,
  listIndexedLocalDocuments,
  listLiteratureMatrices,
  listTrashItems,
  listVisualBoards,
  listVocabularyCards,
  listWorkingDocuments,
  listWorkspaces,
  restoreTrashItem,
  saveAnnotation,
  saveBookmark,
  saveCitation,
  saveDocumentSnapshot,
  saveIndexedLocalDocument,
  saveLiteratureMatrix,
  saveSourceBlob,
  saveVisualBoard,
  saveVocabularyCard,
  saveWorkingDocument,
  saveWorkspace,
  sha256Hex,
  softDeleteWorkingDocument,
} from '../core/storage/workspaceStore';
import {
  DEFAULT_PAGE_SETUP,
  type BookmarkRecord,
  type CitationStyle,
  type DocumentSnapshotRecord,
  type IndexedLocalDocument,
  type LiteratureMatrixRecord,
  type PageSetupConfig,
  type PdfAnnotationRecord,
  type SourceLinkPayload,
  type SourceMetadata,
  type ThemeMode,
  type TrashItemRecord,
  type VisualBoardRecord,
  type VocabularyCardRecord,
  type WorkingDocumentRecord,
  type WorkspaceRecord,
} from '../core/storage/types';
import { appendTextToMatrixCell, createEmptyMatrix } from '../core/research/literatureMatrix';
import { createEmptyResearchBoard } from '../core/research/visualBoard';
import { indexSingleLocalFile } from '../core/search/localFolderIndexer';
const OcrStudioDialog = lazy(() =>
  import('./ocr/OcrStudioDialog').then((m) => ({ default: m.OcrStudioDialog })),
);
const LiteratureMatrixModal = lazy(() =>
  import('./research/LiteratureMatrixModal').then((m) => ({ default: m.LiteratureMatrixModal })),
);
const VisualResearchBoardModal = lazy(() =>
  import('./research/VisualResearchBoardModal').then((m) => ({ default: m.VisualResearchBoardModal })),
);
const DocumentCompareModal = lazy(() =>
  import('./research/DocumentCompareModal').then((m) => ({ default: m.DocumentCompareModal })),
);
const FormsSignDialog = lazy(() =>
  import('./pro/FormsSignDialog').then((m) => ({ default: m.FormsSignDialog })),
);
const RedactionDialog = lazy(() =>
  import('./pro/RedactionDialog').then((m) => ({ default: m.RedactionDialog })),
);
const BatchManagerDialog = lazy(() =>
  import('./pro/BatchManagerDialog').then((m) => ({ default: m.BatchManagerDialog })),
);
const AiAssistantDialog = lazy(() =>
  import('./pro/AiAssistantDialog').then((m) => ({ default: m.AiAssistantDialog })),
);
import { TopMenuBar, type TopMenuDefinition } from './TopMenuBar';
import { LeftSidebar } from './sidebar/LeftSidebar';
import { PdfViewerPane } from './viewer/PdfViewerPane';
import { WordEditorPane, type WordEditorHandle } from './editor/WordEditorPane';
import {
  AboutGuideDialog,
  CommandPaletteDialog,
  ConversionReportDialog,
  NativeModalDialog,
  PdfToolsDialog,
  SecurityInspectorDialog,
  SourceMetadataDialog,
  type PaletteCommand,
  type PdfToolTab,
} from './dialogs/StudioDialogs';
import type {
  ActiveHighlightPulse,
  EditorViewMode,
  OpenDocumentTab,
  SidebarTabId,
  StudioLayoutMode,
  TransferRequest,
  ViewerLayoutMode,
} from './types';

// Register Phase 4 extended format adapters (ODT, EPUB, RTF, CSV/TSV) once at module load
registerExtendedFormatAdapters();

const StudioInner: React.FC<{
  initialTheme: ThemeMode;
  onPersistTheme: (theme: ThemeMode) => void;
}> = ({ initialTheme, onPersistTheme }) => {
  const { t, locale, format } = useI18n();

  // Workspace & persisted records
  const [workspaces, setWorkspaces] = useState<WorkspaceRecord[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceRecord | null>(null);
  const [workingDocs, setWorkingDocs] = useState<WorkingDocumentRecord[]>([]);
  const [activeDocId, setActiveDocId] = useState<string>('');
  const [snapshots, setSnapshots] = useState<DocumentSnapshotRecord[]>([]);
  const [trashItems, setTrashItems] = useState<TrashItemRecord[]>([]);
  const [annotations, setAnnotations] = useState<PdfAnnotationRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [sources, setSources] = useState<SourceMetadata[]>([]);
  const [vocabCards, setVocabCards] = useState<VocabularyCardRecord[]>([]);
  const [literatureMatrix, setLiteratureMatrix] = useState<LiteratureMatrixRecord | null>(null);
  const [visualBoard, setVisualBoard] = useState<VisualBoardRecord | null>(null);
  const [indexedDocs, setIndexedDocs] = useState<IndexedLocalDocument[]>([]);

  // Open viewer tabs
  const [tabs, setTabs] = useState<OpenDocumentTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [scrollCommand, setScrollCommand] = useState<{ docId: string; pageNumber: number; nonce: number } | null>(null);
  const [activePulse, setActivePulse] = useState<ActiveHighlightPulse | null>(null);
  const [editModeToggleNonce, setEditModeToggleNonce] = useState(0);

  // Layout, themes & modes
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);
  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [showRightEditor, setShowRightEditor] = useState(true);
  const [leftWidth, setLeftWidth] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 1400 ? 245 : 285));
  const [rightWidth, setRightWidth] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 1400 ? 410 : 480));
  const [sidebarTab, setSidebarTab] = useState<SidebarTabId>('thumbnails');
  const [viewerLayout, setViewerLayout] = useState<ViewerLayoutMode>('continuous');
  const [nightReading, setNightReading] = useState(false);
  const [editorViewMode, setEditorViewMode] = useState<EditorViewMode>('paginated');
  const [studioLayoutMode, setStudioLayoutMode] = useState<StudioLayoutMode>('split');
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('apa7');
  const [glossaryQuery, setGlossaryQuery] = useState<{ word: string; sourceDocName?: string; sourcePage?: number } | null>(null);

  // Auto-save, tasks & UX feedback
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [toast, setToast] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [activeTaskLabel, setActiveTaskLabel] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  // Dialog states
  const [pdfToolsDialog, setPdfToolsDialog] = useState<{ open: boolean; tab: PdfToolTab }>({ open: false, tab: 'merge' });
  const [ocrDialogOpen, setOcrDialogOpen] = useState(false);
  const [matrixDialogOpen, setMatrixDialogOpen] = useState(false);
  const [boardDialogOpen, setBoardDialogOpen] = useState(false);
  const [compareDialogOpen, setCompareDialogOpen] = useState(false);
  const [formsSignDialogOpen, setFormsSignDialogOpen] = useState(false);
  const [redactionDialogOpen, setRedactionDialogOpen] = useState(false);
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [securityDialogOpen, setSecurityDialogOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<SourceMetadata | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [conversionReport, setConversionReport] = useState<ConversionReport | null>(null);
  const [aboutMode, setAboutMode] = useState<'about' | 'shortcuts' | 'guide' | null>(null);
  const [backupDialogOpen, setBackupDialogOpen] = useState(false);
  const [backupIncludePdfs, setBackupIncludePdfs] = useState(true);
  const [externalLinkConfirm, setExternalLinkConfirm] = useState<string | null>(null);
  const [remoteUrlConsent, setRemoteUrlConsent] = useState<string | null>(null);
  const [relinkPrompt, setRelinkPrompt] = useState<SourceLinkPayload | null>(null);

  // Refs
  const editorRef = useRef<WordEditorHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const refImportInputRef = useRef<HTMLInputElement | null>(null);
  const relinkInputRef = useRef<HTMLInputElement | null>(null);
  const restoreBackupInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const activeTaskAbortRef = useRef<AbortController | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setLiveAnnouncement(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Apply theme attribute on :root
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    onPersistTheme(theme);
  }, [theme, onPersistTheme]);

  const localeRef = useRef(locale);
  localeRef.current = locale;
  const untitledLabelRef = useRef(t.editor.untitledDoc);
  untitledLabelRef.current = t.editor.untitledDoc;
  const matrixTitleRef = useRef(t.researchSuite.matrixTitle);
  matrixTitleRef.current = t.researchSuite.matrixTitle;
  const boardTitleRef = useRef(t.researchSuite.boardTitle);
  boardTitleRef.current = t.researchSuite.boardTitle;

  // Load workspace data from IndexedDB (stable reference — NEVER re-triggers on language switch!)
  const loadWorkspaceData = useCallback(async (ws: WorkspaceRecord) => {
    const [docs, anns, bms, cits, vocs, trash, matrices, boards, indexed] = await Promise.all([
      listWorkingDocuments(ws.id),
      listAnnotations(ws.id),
      listBookmarks(ws.id),
      listCitations(ws.id),
      listVocabularyCards(ws.id),
      listTrashItems(ws.id),
      listLiteratureMatrices(ws.id),
      listVisualBoards(ws.id),
      listIndexedLocalDocuments(ws.id),
    ]);

    let finalDocs = docs;
    if (finalDocs.length === 0) {
      const now = Date.now();
      const fresh: WorkingDocumentRecord = {
        id: createId('doc'),
        workspaceId: ws.id,
        title: untitledLabelRef.current,
        content: { type: 'doc', content: [{ type: 'paragraph' }] },
        pageSetup: { ...DEFAULT_PAGE_SETUP },
        wordCount: 0,
        charCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      await saveWorkingDocument(fresh);
      finalDocs = [fresh];
    }

    let activeMatrix = matrices[0];
    if (!activeMatrix) {
      activeMatrix = createEmptyMatrix(createId('mat'), ws.id, matrixTitleRef.current, localeRef.current);
      await saveLiteratureMatrix(activeMatrix);
    }

    let activeBoard = boards[0];
    if (!activeBoard) {
      activeBoard = createEmptyResearchBoard(createId('brd'), ws.id, boardTitleRef.current);
      await saveVisualBoard(activeBoard);
    }

    const chosenDoc = finalDocs.find((d) => d.id === ws.activeDocumentId) ?? finalDocs[0];
    const snaps = await listDocumentSnapshots(chosenDoc.id);

    setActiveWorkspace(ws);
    setWorkingDocs(finalDocs);
    setActiveDocId(chosenDoc.id);
    setSnapshots(snaps);
    setAnnotations(anns);
    setBookmarks(bms);
    setSources(cits);
    setVocabCards(vocs);
    setTrashItems(trash);
    setLiteratureMatrix(activeMatrix);
    setVisualBoard(activeBoard);
    setIndexedDocs(indexed);
  }, []);

  // Bootstrap initial workspace & check pending remote PDF URL from Edge context menu
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { workspace } = await ensureDefaultWorkspace();
      const allWs = await listWorkspaces();
      if (!mounted) return;
      setWorkspaces(allWs);
      await loadWorkspaceData(workspace);

      const pending = await platformAdapter.consumePendingRemoteUrl();
      if (mounted && pending?.url) {
        const checked = validateSafeExternalUrl(pending.url);
        if (checked.safe && checked.normalizedUrl) {
          setRemoteUrlConsent(checked.normalizedUrl);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadWorkspaceData]);

  // Guard against closing with unsaved changes
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (saveStatus === 'dirty' || saveStatus === 'saving') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [saveStatus]);

  const activeDoc = useMemo(
    () => workingDocs.find((d) => d.id === activeDocId) ?? workingDocs[0] ?? null,
    [workingDocs, activeDocId],
  );

  const activeTab = useMemo(
    () => tabs.find((tb) => tb.docId === activeTabId) ?? null,
    [tabs, activeTabId],
  );

  // Automatic 5-minute snapshot timer for active document
  useEffect(() => {
    if (!activeDoc || activeDoc.wordCount === 0) return;
    const interval = window.setInterval(() => {
      void saveDocumentSnapshot(activeDoc, 'Auto Snapshot').then(async () => {
        const snaps = await listDocumentSnapshots(activeDoc.id);
        setSnapshots(snaps);
      });
    }, 5 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [activeDoc]);

  // Update document title dynamically for accessibility & browser tab clarity
  useEffect(() => {
    document.title = activeTab ? `${activeTab.name} | ${BRAND.name}` : BRAND.name;
  }, [activeTab]);

  // Open any supported file bytes into the studio
  const openBytesAsDocument = useCallback(
    async (
      name: string,
      mimeType: string,
      bytes: Uint8Array,
      opts?: { existingDocId?: string; initialPage?: number; relinkPayload?: SourceLinkPayload },
    ) => {
      if (!activeWorkspace) return;
      const detected = formatRegistry.detectFormat(name, bytes);
      const formatId = detected?.id ?? 'unknown';

      // Portable workspace restore
      if (formatId === 'antstudio-workspace') {
        try {
          const restored = await importWorkspaceArchive(bytes);
          const all = await listWorkspaces();
          setWorkspaces(all);
          await loadWorkspaceData(restored);
          notify(`${t.common.success}: ${restored.name}`);
        } catch (err) {
          notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
        }
        return;
      }

      // Academic references import
      if (formatId === 'bibtex' || formatId === 'ris' || formatId === 'csl-json') {
        try {
          const raw = new TextDecoder('utf-8').decode(bytes);
          const parsed =
            formatId === 'bibtex'
              ? parseBibtex(raw, activeWorkspace.id)
              : formatId === 'ris'
                ? parseRis(raw, activeWorkspace.id)
                : parseCslJson(raw, activeWorkspace.id);
          let addedCount = 0;
          const current = [...sources];
          for (const item of parsed) {
            if (!detectDuplicateSource(item, current)) {
              await saveCitation(item);
              current.unshift(item);
              addedCount++;
            }
          }
          setSources(await listCitations(activeWorkspace.id));
          setSidebarTab('sources');
          setShowLeftSidebar(true);
          notify(`${t.common.import}: +${addedCount} ${t.sidebar.sources}`);
        } catch (err) {
          notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
        }
        return;
      }

      // DOCX true editable import directly into working editor
      if (formatId === 'docx') {
        setActiveTaskLabel(`DOCX: ${name}`);
        try {
          const copyBuf = new ArrayBuffer(bytes.byteLength);
          new Uint8Array(copyBuf).set(bytes);
          const { html, report } = await importDocxEditable(copyBuf);
          const now = Date.now();
          const stem = name.replace(/\.docx$/i, '');
          const newDoc: WorkingDocumentRecord = {
            id: createId('doc'),
            workspaceId: activeWorkspace.id,
            title: stem,
            content: { type: 'doc', content: [{ type: 'paragraph' }] },
            pageSetup: { ...DEFAULT_PAGE_SETUP },
            wordCount: 0,
            charCount: 0,
            createdAt: now,
            updatedAt: now,
          };
          await saveWorkingDocument(newDoc);
          setWorkingDocs((prev) => [newDoc, ...prev]);
          setActiveDocId(newDoc.id);
          setShowRightEditor(true);
          requestAnimationFrame(() => {
            editorRef.current?.setHtmlContent(html, newDoc.id);
          });
          setConversionReport(report);
        } catch (err) {
          notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          setActiveTaskLabel(null);
        }
        return;
      }

      // UYAP Document Format (.udf) full editable import directly into working editor
      if (formatId === 'udf') {
        setActiveTaskLabel(`UYAP UDF: ${name}`);
        try {
          const parsedUdf = await importUdfEditable(bytes);
          const now = Date.now();
          const stem = name.replace(/\.udf$/i, '');
          const newDoc: WorkingDocumentRecord = {
            id: createId('doc'),
            workspaceId: activeWorkspace.id,
            title: stem,
            content: { type: 'doc', content: [{ type: 'paragraph' }] },
            pageSetup: { ...parsedUdf.pageSetup },
            wordCount: 0,
            charCount: 0,
            createdAt: now,
            updatedAt: now,
          };
          await saveWorkingDocument(newDoc);
          setWorkingDocs((prev) => [newDoc, ...prev]);
          setActiveDocId(newDoc.id);
          setShowRightEditor(true);
          requestAnimationFrame(() => {
            editorRef.current?.setHtmlContent(parsedUdf.html, newDoc.id);
          });
          notify(
            parsedUdf.hasElectronicSignature
              ? `${format(t.pdfEditor.udfOpenedSuccess, { version: parsedUdf.formatId })} — ${t.pdfEditor.udfSignedWarning}`
              : format(t.pdfEditor.udfOpenedSuccess, { version: parsedUdf.formatId }),
          );
        } catch (err) {
          notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          setActiveTaskLabel(null);
        }
        return;
      }

      // ODT editable import directly into working editor
      if (formatId === 'odt') {
        setActiveTaskLabel(`ODT: ${name}`);
        try {
          const { html, warnings } = await importOdtEditable(bytes);
          const now = Date.now();
          const stem = name.replace(/\.odt$/i, '');
          const newDoc: WorkingDocumentRecord = {
            id: createId('doc'),
            workspaceId: activeWorkspace.id,
            title: stem,
            content: { type: 'doc', content: [{ type: 'paragraph' }] },
            pageSetup: { ...DEFAULT_PAGE_SETUP },
            wordCount: 0,
            charCount: 0,
            createdAt: now,
            updatedAt: now,
          };
          await saveWorkingDocument(newDoc);
          setWorkingDocs((prev) => [newDoc, ...prev]);
          setActiveDocId(newDoc.id);
          setShowRightEditor(true);
          requestAnimationFrame(() => {
            editorRef.current?.setHtmlContent(html, newDoc.id);
          });
          notify(warnings.length > 0 ? `${t.common.success} (${warnings[0]})` : `${t.common.success}: ${name}`);
        } catch (err) {
          notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          setActiveTaskLabel(null);
        }
        return;
      }

      const fileHash = await sha256Hex(bytes);
      const docId = opts?.existingDocId ?? createId('pdf');

      // DRM-free EPUB sanitized multi-chapter reader tab
      if (formatId === 'epub') {
        setActiveTaskLabel(`EPUB: ${name}`);
        try {
          const epub = await importEpubReadable(bytes);
          const tab: OpenDocumentTab = {
            docId,
            name: epub.title ? `${epub.title} (${name})` : name,
            formatId: 'epub',
            mimeType: 'application/epub+zip',
            fileHash,
            bytes,
            previewHtml: epub.combinedHtml,
            previewText: epub.combinedText,
            currentPage: 1,
            zoom: 1,
            rotation: 0,
            openedAt: Date.now(),
          };
          setTabs((prev) => [...prev, tab]);
          setActiveTabId(docId);
          notify(`${t.common.success}: ${epub.chapters.length} ch.`);
        } catch (err) {
          notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          setActiveTaskLabel(null);
        }
        return;
      }

      // CSV / TSV structured table preview + 1-click editable table import
      if (formatId === 'csv') {
        const text = new TextDecoder('utf-8').decode(bytes);
        const delimiter = name.toLowerCase().endsWith('.tsv') ? '\t' : ',';
        const rows = parseDelimitedTable(text, delimiter);
        const esc = (s: string) =>
          s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const tableHtml =
          rows.length > 0
            ? `<table><tbody>${rows
                .map(
                  (r, ri) =>
                    `<tr>${r
                      .map((c) => (ri === 0 ? `<th>${esc(c)}</th>` : `<td>${esc(c)}</td>`))
                      .join('')}</tr>`,
                )
                .join('')}</tbody></table>`
            : '<p></p>';
        const tab: OpenDocumentTab = {
          docId,
          name,
          formatId: 'csv',
          mimeType: delimiter === '\t' ? 'text/tab-separated-values' : 'text/csv',
          fileHash,
          bytes,
          previewText: text,
          previewHtml: sanitizeHtmlToString(tableHtml),
          previewTableRows: rows,
          currentPage: 1,
          zoom: 1,
          rotation: 0,
          openedAt: Date.now(),
        };
        setTabs((prev) => [...prev, tab]);
        setActiveTabId(docId);
        return;
      }

      // XLSX native multi-sheet preview + 1-click editable table import
      if (formatId === 'xlsx') {
        setActiveTaskLabel(`XLSX: ${name}`);
        try {
          const wb = await importXlsxEditable(bytes);
          const tab: OpenDocumentTab = {
            docId,
            name,
            formatId: 'xlsx',
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            fileHash,
            bytes,
            previewHtml: wb.combinedHtml,
            previewText: wb.combinedText,
            previewTableRows: wb.primaryRows,
            currentPage: 1,
            zoom: 1,
            rotation: 0,
            openedAt: Date.now(),
          };
          setTabs((prev) => [...prev, tab]);
          setActiveTabId(docId);
          notify(`${t.common.success}: ${wb.sheets.length} sheet(s)`);
        } catch (err) {
          notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          setActiveTaskLabel(null);
        }
        return;
      }

      // PPTX sanitized slide-by-slide & speaker notes reader
      if (formatId === 'pptx') {
        setActiveTaskLabel(`PPTX: ${name}`);
        try {
          const deck = await importPptxReadable(bytes);
          const tab: OpenDocumentTab = {
            docId,
            name,
            formatId: 'pptx',
            mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            fileHash,
            bytes,
            previewHtml: deck.combinedHtml,
            previewText: deck.combinedText,
            currentPage: 1,
            zoom: 1,
            rotation: 0,
            openedAt: Date.now(),
          };
          setTabs((prev) => [...prev, tab]);
          setActiveTabId(docId);
          notify(`${t.common.success}: ${deck.slides.length} slide(s)`);
        } catch (err) {
          notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          setActiveTaskLabel(null);
        }
        return;
      }

      // PDF opening
      if (formatId === 'pdf') {
        setActiveTaskLabel(`PDF: ${name}`);
        try {
          const loadedPdf = await loadPdfFromBytes(bytes);

          // Persist source blob locally for session restore & portable workspace export
          const blobCopy = new ArrayBuffer(bytes.byteLength);
          new Uint8Array(blobCopy).set(bytes);
          await saveSourceBlob({
            docId,
            workspaceId: activeWorkspace.id,
            name,
            mimeType: 'application/pdf',
            fileHash,
            bytes: blobCopy,
            savedAt: Date.now(),
          });

          const lastKnown = activeWorkspace.recentFiles.find((r) => r.fileHash === fileHash);
          const initialPage = opts?.initialPage ?? lastKnown?.lastPage ?? 1;

          const newTab: OpenDocumentTab = {
            docId,
            name,
            formatId: 'pdf',
            mimeType: 'application/pdf',
            fileHash,
            bytes,
            pdf: loadedPdf,
            currentPage: Math.max(1, Math.min(loadedPdf.numPages, initialPage)),
            zoom: 1.1,
            rotation: 0,
            openedAt: Date.now(),
          };

          setTabs((prev) => [...prev.filter((p) => p.docId !== docId), newTab]);
          setActiveTabId(docId);

          // Update recent files list
          const updatedRecent = [
            { docId, name, fileHash, lastPage: newTab.currentPage, openedAt: Date.now() },
            ...activeWorkspace.recentFiles.filter((r) => r.fileHash !== fileHash),
          ].slice(0, 15);
          const updatedWs = { ...activeWorkspace, recentFiles: updatedRecent };
          setActiveWorkspace(updatedWs);
          await saveWorkspace(updatedWs);

          // Auto-extract real observable metadata (zero fabrication!)
          const heuristics = extractBibliographicHeuristics(loadedPdf.firstPageText);
          const authorRaw = loadedPdf.info.Author || '';
          const parsedAuthors = authorRaw
            ? authorRaw
                .split(/[;,]/)
                .map((a) => a.trim())
                .filter(Boolean)
            : [];
          const candidateMeta: SourceMetadata = {
            id: createId('cit'),
            workspaceId: activeWorkspace.id,
            fileName: name,
            fileHash,
            title: loadedPdf.info.Title || undefined,
            authors: parsedAuthors,
            year: heuristics.year,
            doi: heuristics.doi,
            isbn: heuristics.isbn,
            verificationStatus: 'auto-detected',
            tags: [],
            readingStatus: 'reading',
            favorite: false,
            addedAt: Date.now(),
            updatedAt: Date.now(),
          };

          const existingSources = await listCitations(activeWorkspace.id);
          if (!detectDuplicateSource(candidateMeta, existingSources)) {
            await saveCitation(candidateMeta);
            setSources(await listCitations(activeWorkspace.id));
          }

          if (opts?.relinkPayload) {
            setScrollCommand({ docId, pageNumber: opts.relinkPayload.pageNumber, nonce: Date.now() });
            setActivePulse({
              docId,
              pageNumber: opts.relinkPayload.pageNumber,
              rects: opts.relinkPayload.rects,
              nonce: Date.now(),
            });
          }
        } catch (err) {
          console.error('[AntPDF] PDF open failed:', err);
          notify(t.viewer.corruptPdfError);
        } finally {
          setActiveTaskLabel(null);
        }
        return;
      }

      // Images (sanitizes untrusted SVG markup before Blob URL / editor insertion!)
      if (formatId === 'image') {
        const isSvg = mimeType === 'image/svg+xml' || name.toLowerCase().endsWith('.svg');
        let safeBytes = bytes;
        if (isSvg) {
          const cleanSvg = sanitizeSvgToString(new TextDecoder('utf-8').decode(bytes));
          safeBytes = new TextEncoder().encode(cleanSvg);
        }
        const resolvedMime = isSvg ? 'image/svg+xml' : mimeType || 'image/png';
        const blob = new Blob([new Uint8Array(safeBytes)], { type: resolvedMime });
        const previewImageUrl = URL.createObjectURL(blob);
        const tab: OpenDocumentTab = {
          docId,
          name,
          formatId: 'image',
          mimeType: resolvedMime,
          fileHash,
          bytes: safeBytes,
          previewImageUrl,
          currentPage: 1,
          zoom: 1,
          rotation: 0,
          openedAt: Date.now(),
        };
        setTabs((prev) => [...prev, tab]);
        setActiveTabId(docId);
        return;
      }

      // HTML / Markdown / TXT
      if (formatId === 'html' || formatId === 'markdown' || formatId === 'txt') {
        const text = new TextDecoder('utf-8').decode(bytes);
        const tab: OpenDocumentTab = {
          docId,
          name,
          formatId,
          mimeType: mimeType || 'text/plain',
          fileHash,
          bytes,
          previewText: text,
          previewHtml: formatId === 'html' ? sanitizeHtmlToString(text) : undefined,
          currentPage: 1,
          zoom: 1,
          rotation: 0,
          openedAt: Date.now(),
        };
        setTabs((prev) => [...prev, tab]);
        setActiveTabId(docId);
        return;
      }

      notify(`${t.common.warning}: Unsupported format "${name}"`);
    },
    [activeWorkspace, loadWorkspaceData, notify, sources, t],
  );

  const handleFilesInput = async (files: FileList | File[]) => {
    for (const file of Array.from(files)) {
      const buf = new Uint8Array(await file.arrayBuffer());
      await openBytesAsDocument(file.name, file.type, buf);
    }
  };

  const handleOpenSamplePdf = useCallback(async () => {
    setActiveTaskLabel('Sample Academic PDF');
    try {
      const sampleBytes = await generateSampleAcademicPdf();
      await openBytesAsDocument('Ornek_Akademik_Makale_TR_EN_2026.pdf', 'application/pdf', sampleBytes);
      notify(t.common.ready);
    } finally {
      setActiveTaskLabel(null);
    }
  }, [notify, openBytesAsDocument, t.common.ready]);

  // Editor content update with 800ms debounced IndexedDB auto-save
  const handleEditorContentChange = useCallback(
    (docId: string, json: JSONContent, wordCount: number, charCount: number) => {
      setSaveStatus('dirty');
      setWorkingDocs((prev) =>
        prev.map((d) =>
          d.id === docId ? { ...d, content: json, wordCount, charCount, updatedAt: Date.now() } : d,
        ),
      );

      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        setSaveStatus('saving');
        setWorkingDocs((curr) => {
          const target = curr.find((d) => d.id === docId);
          if (target) {
            void saveWorkingDocument(target).then(() => setSaveStatus('saved'));
          }
          return curr;
        });
      }, 800);
    },
    [],
  );

  const handleCreateWorkingDoc = useCallback(
    (initialTitle?: string): WorkingDocumentRecord => {
      const wsId = activeWorkspace?.id ?? 'ws_default';
      const now = Date.now();
      const created: WorkingDocumentRecord = {
        id: createId('doc'),
        workspaceId: wsId,
        title: initialTitle || `${t.editor.untitledDoc} ${workingDocs.length + 1}`,
        content: { type: 'doc', content: [{ type: 'paragraph' }] },
        pageSetup: { ...DEFAULT_PAGE_SETUP },
        wordCount: 0,
        charCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      setWorkingDocs((prev) => [created, ...prev]);
      setActiveDocId(created.id);
      void saveWorkingDocument(created);
      if (activeWorkspace) {
        const nextWs = { ...activeWorkspace, activeDocumentId: created.id };
        setActiveWorkspace(nextWs);
        void saveWorkspace(nextWs);
      }
      return created;
    },
    [activeWorkspace, t.editor.untitledDoc, workingDocs.length],
  );

  const handleSaveManualSnapshot = useCallback(async () => {
    if (!activeDoc) return;
    await saveWorkingDocument(activeDoc);
    await saveDocumentSnapshot(activeDoc, `Manual ${new Date().toLocaleTimeString()}`);
    setSnapshots(await listDocumentSnapshots(activeDoc.id));
    setSaveStatus('saved');
    notify(t.editor.saved);
  }, [activeDoc, notify, t.editor.saved]);

  // Bidirectional source jump (Section 9.3!)
  const handleJumpToSource = useCallback(
    async (payload: SourceLinkPayload) => {
      if (studioLayoutMode === 'focus-editor') {
        setStudioLayoutMode('split');
      }

      // 1. Check currently open tabs by docId, fileHash, or fileName
      const openMatch = tabs.find(
        (tb) =>
          (payload.sourceDocId && tb.docId === payload.sourceDocId) ||
          (payload.fileHash && tb.fileHash === payload.fileHash) ||
          tb.name === payload.sourceDocName,
      );

      if (openMatch) {
        setActiveTabId(openMatch.docId);
        setScrollCommand({ docId: openMatch.docId, pageNumber: payload.pageNumber, nonce: Date.now() });
        setActivePulse({
          docId: openMatch.docId,
          pageNumber: payload.pageNumber,
          rects: payload.rects,
          nonce: Date.now(),
        });
        notify(t.viewer.highlightPulseLabel);
        return;
      }

      // 2. Try reopening cached local blob from IndexedDB
      if (payload.sourceDocId) {
        const stored = await getSourceBlob(payload.sourceDocId);
        if (stored) {
          await openBytesAsDocument(stored.name, stored.mimeType, new Uint8Array(stored.bytes), {
            existingDocId: stored.docId,
            initialPage: payload.pageNumber,
            relinkPayload: payload,
          });
          notify(t.viewer.highlightPulseLabel);
          return;
        }
      }

      // 3. File missing or moved — offer clean Relocate / Re-link modal!
      setRelinkPrompt(payload);
    },
    [notify, openBytesAsDocument, studioLayoutMode, t.viewer.highlightPulseLabel, tabs],
  );

  // Export handlers
  const handleExportDocx = async () => {
    if (!activeDoc || !editorRef.current) return;
    setActiveTaskLabel('DOCX Export');
    try {
      const { bytes, report } = await exportEditorToDocx(
        editorRef.current.getJson(),
        activeDoc.title,
        activeDoc.pageSetup,
      );
      await platformAdapter.saveBlob(
        new Blob([new Uint8Array(bytes)], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }),
        {
          suggestedName: `${activeDoc.title}.docx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          extension: '.docx',
        },
      );
      setConversionReport(report);
      notify(t.common.success);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      setActiveTaskLabel(null);
    }
  };

  const handleExportPdf = async () => {
    if (!activeDoc || !editorRef.current) return;
    setActiveTaskLabel('PDF Export');
    try {
      const bytes = await exportEditorToUnicodePdf(
        editorRef.current.getJson(),
        activeDoc.title,
        activeDoc.pageSetup,
      );
      await platformAdapter.saveBlob(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), {
        suggestedName: `${activeDoc.title}.pdf`,
        mimeType: 'application/pdf',
        extension: '.pdf',
      });
      notify(t.common.success);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      setActiveTaskLabel(null);
    }
  };

  const handleExportUdf = async () => {
    if (!activeDoc || !editorRef.current) return;
    setActiveTaskLabel('UYAP UDF Export');
    try {
      const bytes = await exportEditorToUdf(editorRef.current.getJson(), activeDoc.pageSetup);
      await platformAdapter.saveBlob(
        new Blob([new Uint8Array(bytes)], { type: 'application/vnd.uyap.udf' }),
        {
          suggestedName: `${activeDoc.title}.udf`,
          mimeType: 'application/vnd.uyap.udf',
          extension: '.udf',
        },
      );
      notify(t.common.success);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      setActiveTaskLabel(null);
    }
  };

  const handleExportOdt = async () => {
    if (!activeDoc || !editorRef.current) return;
    setActiveTaskLabel('ODT Export');
    try {
      const bytes = await exportEditorToOdt(editorRef.current.getJson(), activeDoc.title);
      await platformAdapter.saveBlob(
        new Blob([new Uint8Array(bytes)], { type: 'application/vnd.oasis.opendocument.text' }),
        {
          suggestedName: `${activeDoc.title}.odt`,
          mimeType: 'application/vnd.oasis.opendocument.text',
          extension: '.odt',
        },
      );
      notify(t.common.success);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      setActiveTaskLabel(null);
    }
  };

  const handleExportRtf = async () => {
    if (!activeDoc || !editorRef.current) return;
    const rtf = exportEditorToRtf(editorRef.current.getJson(), activeDoc.title);
    await platformAdapter.saveBlob(new Blob([rtf], { type: 'application/rtf;charset=utf-8' }), {
      suggestedName: `${activeDoc.title}.rtf`,
      mimeType: 'application/rtf',
      extension: '.rtf',
    });
    notify(t.common.success);
  };

  const handleExportEpub = async () => {
    if (!activeDoc || !editorRef.current) return;
    setActiveTaskLabel('EPUB Export');
    try {
      const bytes = await exportEditorToEpub(
        editorRef.current.getHtml(),
        activeDoc.title,
        locale.slice(0, 2),
      );
      await platformAdapter.saveBlob(new Blob([new Uint8Array(bytes)], { type: 'application/epub+zip' }), {
        suggestedName: `${activeDoc.title}.epub`,
        mimeType: 'application/epub+zip',
        extension: '.epub',
      });
      notify(t.common.success);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      setActiveTaskLabel(null);
    }
  };

  const handleExportTextFormat = async (kind: 'md' | 'html' | 'txt') => {
    if (!activeDoc || !editorRef.current) return;
    const json = editorRef.current.getJson();
    const content =
      kind === 'md'
        ? exportEditorToMarkdown(json, activeDoc.title)
        : kind === 'html'
          ? exportEditorToStandaloneHtml(editorRef.current.getHtml(), activeDoc.title, locale.slice(0, 2))
          : exportEditorToPlainText(json);
    const mime = kind === 'md' ? 'text/markdown' : kind === 'html' ? 'text/html' : 'text/plain';
    await platformAdapter.saveBlob(new Blob([content], { type: `${mime};charset=utf-8` }), {
      suggestedName: `${activeDoc.title}.${kind}`,
      mimeType: mime,
      extension: `.${kind}`,
    });
    notify(t.common.success);
  };

  const handleApplyEditedPdf = async (
    docId: string,
    editedBytes: Uint8Array,
    summaryMsg: string,
    downloadCopy = false,
  ) => {
    const targetTab = tabs.find((tb) => tb.docId === docId);
    if (!targetTab || !activeWorkspace) return;
    setActiveTaskLabel('PDF Update');
    try {
      const reloaded = await loadPdfFromBytes(editedBytes);
      const newHash = await sha256Hex(editedBytes);
      const oldPdf = targetTab.pdf;

      // Persist updated non-destructive PDF blob locally
      const blobCopy = new ArrayBuffer(editedBytes.byteLength);
      new Uint8Array(blobCopy).set(editedBytes);
      await saveSourceBlob({
        docId,
        workspaceId: activeWorkspace.id,
        name: targetTab.name,
        mimeType: 'application/pdf',
        fileHash: newHash,
        bytes: blobCopy,
        savedAt: Date.now(),
      });

      setTabs((prev) =>
        prev.map((tb) =>
          tb.docId === docId
            ? {
                ...tb,
                bytes: editedBytes,
                fileHash: newHash,
                pdf: reloaded,
                currentPage: Math.min(tb.currentPage, reloaded.numPages),
              }
            : tb,
        ),
      );
      void oldPdf?.dispose();

      if (downloadCopy) {
        const stem = targetTab.name.replace(/\.pdf$/i, '');
        try {
          await platformAdapter.saveBlob(new Blob([new Uint8Array(editedBytes)], { type: 'application/pdf' }), {
            suggestedName: `${stem}-duzenlenmis.pdf`,
            mimeType: 'application/pdf',
            extension: '.pdf',
          });
        } catch (err) {
          if (!(err instanceof DOMException && err.name === 'AbortError')) throw err;
        }
      }
      notify(summaryMsg);
    } finally {
      setActiveTaskLabel(null);
    }
  };

  const handleOutputPdfTool = async (bytes: Uint8Array, suggestedName: string, openInTab: boolean) => {
    if (openInTab) {
      await openBytesAsDocument(suggestedName, 'application/pdf', bytes);
    }
    try {
      await platformAdapter.saveBlob(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), {
        suggestedName,
        mimeType: 'application/pdf',
        extension: '.pdf',
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
    }
    notify(`${t.common.success}: ${suggestedName}`);
  };

  const handleQuickSanitizePdf = async () => {
    if (!activeTab?.pdf) return;
    setActiveTaskLabel('Metadata Sanitizer');
    try {
      const clean = await sanitizePdfMetadataAndActions(activeTab.bytes);
      const stem = activeTab.name.replace(/\.pdf$/i, '');
      await handleOutputPdfTool(clean, `${stem}-sanitized.pdf`, true);
    } finally {
      setActiveTaskLabel(null);
    }
  };

  const handleFetchConsentedRemotePdf = async () => {
    if (!remoteUrlConsent) return;
    const targetUrl = remoteUrlConsent;
    setRemoteUrlConsent(null);
    setActiveTaskLabel('Fetching PDF...');
    const ctrl = new AbortController();
    activeTaskAbortRef.current = ctrl;
    try {
      const parsed = new URL(targetUrl);
      const granted = await platformAdapter.requestOriginPermission(`${parsed.origin}/*`);
      if (!granted) {
        notify(t.common.cancel);
        return;
      }
      const res = await fetch(targetUrl, { signal: ctrl.signal, credentials: 'omit' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const fileName = decodeURIComponent(parsed.pathname.split('/').pop() || 'remote-document.pdf');
      await openBytesAsDocument(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`, 'application/pdf', bytes);
    } catch (err) {
      notify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setActiveTaskLabel(null);
      activeTaskAbortRef.current = null;
    }
  };

  // Drag pane splitters
  const startSplitterDrag = (side: 'left' | 'right') => (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const initial = side === 'left' ? leftWidth : rightWidth;

    const onMove = (ev: PointerEvent) => {
      const delta = ev.clientX - startX;
      if (side === 'left') {
        setLeftWidth(Math.max(220, Math.min(480, initial + delta)));
      } else {
        setRightWidth(Math.max(300, Math.min(window.innerWidth - 360, initial - delta)));
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Global keyboard shortcuts (Ctrl+K, Ctrl+O, Ctrl+S, Ctrl+F, Ctrl+/-/0, PageUp/PageDown)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveManualSnapshot();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (activeTab?.pdf) {
          e.preventDefault();
          setShowLeftSidebar(true);
          setSidebarTab('search');
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) {
        if (activeTab?.pdf) {
          e.preventDefault();
          setTabs((prev) =>
            prev.map((tb) =>
              tb.docId === activeTab.docId ? { ...tb, zoom: Number(Math.min(3, tb.zoom + 0.15).toFixed(2)) } : tb,
            ),
          );
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
        if (activeTab?.pdf) {
          e.preventDefault();
          setTabs((prev) =>
            prev.map((tb) =>
              tb.docId === activeTab.docId ? { ...tb, zoom: Number(Math.max(0.4, tb.zoom - 0.15).toFixed(2)) } : tb,
            ),
          );
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        if (activeTab?.pdf) {
          e.preventDefault();
          setTabs((prev) => prev.map((tb) => (tb.docId === activeTab.docId ? { ...tb, zoom: 1 } : tb)));
        }
      } else if (!inEditable && !e.ctrlKey && !e.metaKey && !e.altKey && activeTab?.pdf) {
        if (e.key === 'PageDown') {
          const next = Math.min(activeTab.pdf.numPages, activeTab.currentPage + 1);
          if (next !== activeTab.currentPage) {
            e.preventDefault();
            setScrollCommand({ docId: activeTab.docId, pageNumber: next, nonce: Date.now() });
          }
        } else if (e.key === 'PageUp') {
          const prev = Math.max(1, activeTab.currentPage - 1);
          if (prev !== activeTab.currentPage) {
            e.preventDefault();
            setScrollCommand({ docId: activeTab.docId, pageNumber: prev, nonce: Date.now() });
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, handleSaveManualSnapshot]);

  // Top Menu Bar Definition — EVERY item executes real working logic!
  const menus: TopMenuDefinition[] = useMemo(
    () => [
      {
        id: 'file',
        label: t.menu.file,
        items: [
          { id: 'open', label: t.menu.openFiles, shortcut: 'Ctrl+O', onSelect: () => fileInputRef.current?.click() },
          { id: 'sample', label: t.menu.openSamplePdf, onSelect: () => void handleOpenSamplePdf() },
          { id: 'new-doc', label: t.menu.newWorkingDoc, onSelect: () => handleCreateWorkingDoc() },
          { id: 'snap', label: t.menu.saveSnapshot, shortcut: 'Ctrl+S', separatorBefore: true, onSelect: () => void handleSaveManualSnapshot() },
          { id: 'exp-docx', label: t.menu.exportDocx, separatorBefore: true, onSelect: () => void handleExportDocx() },
          { id: 'exp-udf', label: t.menu.exportUdf, onSelect: () => void handleExportUdf() },
          { id: 'exp-odt', label: t.menu.exportOdt, onSelect: () => void handleExportOdt() },
          { id: 'exp-rtf', label: t.menu.exportRtf, onSelect: () => void handleExportRtf() },
          { id: 'exp-epub', label: t.menu.exportEpub, onSelect: () => void handleExportEpub() },
          { id: 'exp-pdf', label: t.menu.exportPdf, onSelect: () => void handleExportPdf() },
          { id: 'exp-md', label: t.menu.exportMarkdown, onSelect: () => void handleExportTextFormat('md') },
          { id: 'exp-html', label: t.menu.exportHtml, onSelect: () => void handleExportTextFormat('html') },
          { id: 'exp-txt', label: t.menu.exportTxt, onSelect: () => void handleExportTextFormat('txt') },
          { id: 'backup', label: t.menu.backupWorkspace, separatorBefore: true, onSelect: () => setBackupDialogOpen(true) },
          { id: 'restore', label: t.menu.restoreWorkspace, onSelect: () => restoreBackupInputRef.current?.click() },
        ],
      },
      {
        id: 'edit',
        label: t.menu.edit,
        items: [
          { id: 'undo', label: t.menu.undo, shortcut: 'Ctrl+Z', onSelect: () => editorRef.current?.undo() },
          { id: 'redo', label: t.menu.redo, shortcut: 'Ctrl+Y', onSelect: () => editorRef.current?.redo() },
          {
            id: 'edit-pdf-inline',
            label: t.menu.editPdfContent,
            disabled: !activeTab?.pdf,
            separatorBefore: true,
            onSelect: () => {
              setStudioLayoutMode('split');
              setEditModeToggleNonce((n) => n + 1);
            },
          },
          {
            id: 'find-pdf',
            label: t.menu.findInPdf,
            shortcut: 'Ctrl+F',
            separatorBefore: true,
            onSelect: () => {
              setShowLeftSidebar(true);
              setSidebarTab('search');
            },
          },
          {
            id: 'find-editor',
            label: t.menu.findReplaceEditor,
            onSelect: () => {
              setShowRightEditor(true);
              editorRef.current?.openFindReplace();
            },
          },
        ],
      },
      {
        id: 'view',
        label: t.menu.view,
        items: [
          {
            id: 'zoom-in',
            label: t.menu.zoomIn,
            disabled: !activeTab?.pdf,
            onSelect: () =>
              activeTab &&
              setTabs((prev) =>
                prev.map((tb) => (tb.docId === activeTab.docId ? { ...tb, zoom: Number(Math.min(3, tb.zoom + 0.15).toFixed(2)) } : tb)),
              ),
          },
          {
            id: 'zoom-out',
            label: t.menu.zoomOut,
            disabled: !activeTab?.pdf,
            onSelect: () =>
              activeTab &&
              setTabs((prev) =>
                prev.map((tb) => (tb.docId === activeTab.docId ? { ...tb, zoom: Number(Math.max(0.4, tb.zoom - 0.15).toFixed(2)) } : tb)),
              ),
          },
          { id: 'cont', label: t.menu.continuousScroll, separatorBefore: true, onSelect: () => setViewerLayout('continuous') },
          { id: 'single', label: t.menu.singlePage, onSelect: () => setViewerLayout('single') },
          { id: 'two', label: t.menu.twoPage, onSelect: () => setViewerLayout('two-page') },
          { id: 'night', label: t.menu.nightReading, separatorBefore: true, onSelect: () => setNightReading((v) => !v) },
          { id: 'th-light', label: t.menu.themeLight, separatorBefore: true, onSelect: () => setTheme('light') },
          { id: 'th-dark', label: t.menu.themeDark, onSelect: () => setTheme('dark') },
          { id: 'th-sys', label: t.menu.themeSystem, onSelect: () => setTheme('system') },
          { id: 'th-read', label: t.menu.themeReading, onSelect: () => setTheme('reading') },
          { id: 'th-hc', label: t.menu.themeHighContrast, onSelect: () => setTheme('high-contrast') },
        ],
      },
      {
        id: 'insert',
        label: t.menu.insert,
        items: [
          { id: 'ins-table', label: t.menu.insertTable, onSelect: () => editorRef.current?.insertTable() },
          { id: 'ins-toc', label: t.menu.insertToc, onSelect: () => editorRef.current?.insertToc() },
          { id: 'ins-bib', label: t.menu.insertBibliography, onSelect: () => editorRef.current?.insertBibliography(sources, citationStyle) },
          { id: 'ins-pb', label: t.menu.insertPageBreak, onSelect: () => editorRef.current?.insertPageBreak() },
        ],
      },
      {
        id: 'convert',
        label: t.menu.convert,
        items: [
          { id: 'conv-docx-in', label: t.menu.convertDocxToEditor, onSelect: () => fileInputRef.current?.click() },
          { id: 'conv-docx-out', label: t.menu.exportDocx, onSelect: () => void handleExportDocx() },
          { id: 'conv-udf-out', label: t.menu.exportUdf, onSelect: () => void handleExportUdf() },
          { id: 'conv-odt-out', label: t.menu.exportOdt, onSelect: () => void handleExportOdt() },
          { id: 'conv-epub-out', label: t.menu.exportEpub, onSelect: () => void handleExportEpub() },
          { id: 'conv-pdf-out', label: t.menu.exportPdf, onSelect: () => void handleExportPdf() },
          { id: 'conv-img-pdf', label: t.menu.convertImagesToPdf, separatorBefore: true, onSelect: () => setPdfToolsDialog({ open: true, tab: 'images' }) },
        ],
      },
      {
        id: 'tools',
        label: t.menu.tools,
        items: [
          {
            id: 'tool-edit-pdf',
            label: t.menu.editPdfContent,
            disabled: !activeTab?.pdf,
            onSelect: () => {
              setStudioLayoutMode('split');
              setEditModeToggleNonce((n) => n + 1);
            },
          },
          { id: 'tool-merge', label: t.menu.pdfMerge, separatorBefore: true, onSelect: () => setPdfToolsDialog({ open: true, tab: 'merge' }) },
          { id: 'tool-split', label: t.menu.pdfSplit, onSelect: () => setPdfToolsDialog({ open: true, tab: 'split' }) },
          { id: 'tool-pages', label: t.menu.pdfPageManager, onSelect: () => setPdfToolsDialog({ open: true, tab: 'pages' }) },
          { id: 'tool-wm', label: t.menu.pdfWatermark, onSelect: () => setPdfToolsDialog({ open: true, tab: 'watermark' }) },
          { id: 'tool-num', label: t.menu.pdfPageNumbers, onSelect: () => setPdfToolsDialog({ open: true, tab: 'headers' }) },
          { id: 'tool-adv', label: t.menu.pdfAdvancedPages, onSelect: () => setPdfToolsDialog({ open: true, tab: 'advanced' }) },
          { id: 'tool-forms', label: t.menu.formsAndSignatures, separatorBefore: true, onSelect: () => setFormsSignDialogOpen(true) },
          { id: 'tool-batch', label: t.menu.batchManager, onSelect: () => setBatchDialogOpen(true) },
          { id: 'tool-ocr', label: t.menu.offlineOcr, separatorBefore: true, onSelect: () => setOcrDialogOpen(true) },
        ],
      },
      {
        id: 'research',
        label: t.menu.research,
        items: [
          {
            id: 'res-matrix',
            label: t.menu.literatureMatrix,
            onSelect: () => setMatrixDialogOpen(true),
          },
          {
            id: 'res-board',
            label: t.menu.visualResearchBoard,
            onSelect: () => setBoardDialogOpen(true),
          },
          {
            id: 'res-compare',
            label: t.menu.documentCompare,
            onSelect: () => setCompareDialogOpen(true),
          },
          {
            id: 'res-folder-search',
            label: t.menu.localFolderSearch,
            onSelect: () => {
              setShowLeftSidebar(true);
              setSidebarTab('search');
            },
          },
          {
            id: 'res-src',
            label: t.sidebar.sources,
            separatorBefore: true,
            onSelect: () => {
              setShowLeftSidebar(true);
              setSidebarTab('sources');
            },
          },
          { id: 'res-imp', label: t.menu.importBibtexRis, onSelect: () => refImportInputRef.current?.click() },
          { id: 'res-bib', label: t.menu.insertBibliography, onSelect: () => editorRef.current?.insertBibliography(sources, citationStyle) },
          {
            id: 'res-vocab',
            label: t.menu.vocabularyDeck,
            separatorBefore: true,
            onSelect: () => {
              setShowLeftSidebar(true);
              setSidebarTab('vocabulary');
            },
          },
          {
            id: 'res-stop-tts',
            label: t.menu.readAloudStop,
            onSelect: () => {
              if ('speechSynthesis' in window) window.speechSynthesis.cancel();
            },
          },
          {
            id: 'res-ai',
            label: t.menu.optInAiAssistant,
            separatorBefore: true,
            onSelect: () => setAiDialogOpen(true),
          },
        ],
      },
      {
        id: 'security',
        label: t.menu.security,
        items: [
          { id: 'sec-inspect', label: t.menu.securityInspector, onSelect: () => setSecurityDialogOpen(true) },
          {
            id: 'sec-redact',
            label: t.menu.permanentRedaction,
            onSelect: () => setRedactionDialogOpen(true),
          },
          {
            id: 'sec-forms',
            label: t.menu.formsAndSignatures,
            onSelect: () => setFormsSignDialogOpen(true),
          },
          {
            id: 'sec-strip',
            label: t.menu.metadataSanitizer,
            disabled: !activeTab?.pdf,
            onSelect: () => void handleQuickSanitizePdf(),
          },
        ],
      },
      {
        id: 'window',
        label: t.menu.window,
        items: [
          { id: 'win-left', label: t.menu.toggleLeftSidebar, onSelect: () => setShowLeftSidebar((v) => !v) },
          { id: 'win-right', label: t.menu.toggleRightEditor, onSelect: () => setShowRightEditor((v) => !v) },
          { id: 'win-split', label: t.menu.modeSplit, separatorBefore: true, onSelect: () => { setStudioLayoutMode('split'); setShowRightEditor(true); } },
          { id: 'win-focus', label: t.menu.modeFocusEditor, onSelect: () => { setStudioLayoutMode('focus-editor'); setShowRightEditor(true); } },
          { id: 'win-pag', label: t.menu.modePaginated, separatorBefore: true, onSelect: () => setEditorViewMode('paginated') },
          { id: 'win-cont', label: t.menu.modeContinuousEditor, onSelect: () => setEditorViewMode('continuous') },
        ],
      },
      {
        id: 'help',
        label: t.menu.help,
        items: [
          { id: 'help-cmd', label: t.menu.commandPalette, shortcut: 'Ctrl+K', onSelect: () => setCommandPaletteOpen(true) },
          { id: 'help-keys', label: t.menu.keyboardShortcuts, onSelect: () => setAboutMode('shortcuts') },
          { id: 'help-guide', label: t.menu.quickStartGuide, onSelect: () => setAboutMode('guide') },
          { id: 'help-about', label: t.menu.aboutStudio, separatorBefore: true, onSelect: () => setAboutMode('about') },
        ],
      },
    ],
    [activeDoc, activeTab, citationStyle, handleCreateWorkingDoc, handleOpenSamplePdf, handleSaveManualSnapshot, sources, t],
  );

  const paletteCommands: PaletteCommand[] = useMemo(
    () =>
      menus.flatMap((m) =>
        m.items
          .filter((i) => !i.disabled)
          .map((i) => ({
            id: `${m.id}:${i.id}`,
            label: `${m.label} → ${i.label}`,
            shortcut: i.shortcut,
            run: i.onSelect,
          })),
      ),
    [menus],
  );

  if (!activeWorkspace || !activeDoc) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        {t.common.loading}
      </div>
    );
  }

  return (
    <div
      className="studio-shell"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFiles(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFiles(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFiles(false);
        if (e.dataTransfer.files?.length) {
          void handleFilesInput(e.dataTransfer.files);
        }
      }}
    >
      <a href="#studio-main-viewer" className="skip-link visually-hidden">
        {t.common.skipToContent}
      </a>

      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={formatRegistry.getSupportedFileAcceptString()}
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void handleFilesInput(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={refImportInputRef}
        type="file"
        accept=".bib,.ris,.json"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void handleFilesInput(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={restoreBackupInputRef}
        type="file"
        accept=".zip,.antstudio.zip"
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void handleFilesInput(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={relinkInputRef}
        type="file"
        accept=".pdf,application/pdf"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          const pendingRelink = relinkPrompt;
          setRelinkPrompt(null);
          e.target.value = '';
          if (f && pendingRelink) {
            const bytes = new Uint8Array(await f.arrayBuffer());
            await openBytesAsDocument(f.name, 'application/pdf', bytes, {
              existingDocId: pendingRelink.sourceDocId || undefined,
              initialPage: pendingRelink.pageNumber,
              relinkPayload: pendingRelink,
            });
          }
        }}
      />

      {/* Top Desktop Menu Bar */}
      <TopMenuBar
        menus={menus}
        theme={theme}
        workspaceName={activeWorkspace.name}
        onThemeChange={setTheme}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />

      {/* Main 3-Pane Resizable Studio Body */}
      <div className="studio-body">
        {showLeftSidebar && studioLayoutMode === 'split' && (
          <>
            <LeftSidebar
              activeTabId={sidebarTab}
              widthPx={leftWidth}
              activeDocTab={activeTab}
              bookmarks={bookmarks}
              annotations={annotations}
              sources={sources}
              citationStyle={citationStyle}
              vocabCards={vocabCards}
              glossaryQuery={glossaryQuery}
              workspaces={workspaces}
              activeWorkspace={activeWorkspace}
              snapshots={snapshots}
              trashItems={trashItems}
              indexedDocs={indexedDocs}
              onIndexLocalFiles={async (files, folderLabel) => {
                setActiveTaskLabel(`Indexing ${files.length} files...`);
                let count = 0;
                try {
                  for (const file of Array.from(files)) {
                    try {
                      const indexed = await indexSingleLocalFile(file, activeWorkspace.id, folderLabel);
                      if (indexed) {
                        await saveIndexedLocalDocument(indexed);
                        count++;
                      }
                    } catch {
                      // Skip unreadable/corrupt individual file without halting folder indexing
                    }
                  }
                  setIndexedDocs(await listIndexedLocalDocuments(activeWorkspace.id));
                  notify(format(t.researchSuite.indexedDocsCount, { count }));
                } finally {
                  setActiveTaskLabel(null);
                }
              }}
              onClearLocalIndex={async () => {
                await clearIndexedLocalDocuments(activeWorkspace.id);
                setIndexedDocs([]);
                notify(t.common.success);
              }}
              onSelectTabId={setSidebarTab}
              onJumpToPage={(docId, pageNumber) => {
                setActiveTabId(docId);
                setScrollCommand({ docId, pageNumber, nonce: Date.now() });
              }}
              onAddBookmark={async (title) => {
                if (!activeTab?.pdf) return;
                const bm: BookmarkRecord = {
                  id: createId('bm'),
                  workspaceId: activeWorkspace.id,
                  docId: activeTab.docId,
                  docName: activeTab.name,
                  pageNumber: activeTab.currentPage,
                  title,
                  createdAt: Date.now(),
                };
                await saveBookmark(bm);
                setBookmarks(await listBookmarks(activeWorkspace.id));
              }}
              onDeleteBookmark={async (id) => {
                await deleteBookmark(id);
                setBookmarks(await listBookmarks(activeWorkspace.id));
              }}
              onDeleteAnnotation={async (id) => {
                await deleteAnnotation(id);
                setAnnotations(await listAnnotations(activeWorkspace.id));
              }}
              onExportAnnotations={async (fmt) => {
                const content =
                  fmt === 'md'
                    ? exportAnnotationsToMarkdown(annotations)
                    : JSON.stringify(annotations, null, 2);
                const mime = fmt === 'md' ? 'text/markdown' : 'application/json';
                await platformAdapter.saveBlob(new Blob([content], { type: mime }), {
                  suggestedName: `annotations.${fmt}`,
                  mimeType: mime,
                  extension: `.${fmt}`,
                });
                notify(t.common.success);
              }}
              onCitationStyleChange={setCitationStyle}
              onEditSource={setEditingSource}
              onAddManualSource={() =>
                setEditingSource({
                  id: createId('cit'),
                  workspaceId: activeWorkspace.id,
                  fileName: 'manual-source',
                  fileHash: '',
                  authors: [],
                  verificationStatus: 'manual',
                  tags: [],
                  readingStatus: 'unread',
                  favorite: false,
                  addedAt: Date.now(),
                  updatedAt: Date.now(),
                })
              }
              onDeleteSource={async (id) => {
                await deleteCitation(id);
                setSources(await listCitations(activeWorkspace.id));
              }}
              onImportReferences={() => refImportInputRef.current?.click()}
              onExportReferences={async (fmt) => {
                const content =
                  fmt === 'bib'
                    ? exportToBibtex(sources)
                    : fmt === 'ris'
                      ? exportToRis(sources)
                      : exportToCslJson(sources);
                const ext = fmt === 'csl' ? 'json' : fmt;
                await platformAdapter.saveBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), {
                  suggestedName: `references.${ext}`,
                  mimeType: 'text/plain',
                  extension: `.${ext}`,
                });
                notify(t.common.success);
              }}
              onInsertBibliography={() => editorRef.current?.insertBibliography(sources, citationStyle)}
              onSaveVocabCard={async (card) => {
                await saveVocabularyCard({
                  ...card,
                  id: createId('voc'),
                  workspaceId: activeWorkspace.id,
                  createdAt: Date.now(),
                });
                setVocabCards(await listVocabularyCards(activeWorkspace.id));
                notify(t.glossary.savedToFlashcards);
              }}
              onDeleteVocabCard={async (id) => {
                await deleteVocabularyCard(id);
                setVocabCards(await listVocabularyCards(activeWorkspace.id));
              }}
              onExportVocab={async (fmt) => {
                const content = fmt === 'anki' ? exportVocabularyToAnkiTsv(vocabCards) : exportVocabularyToCsv(vocabCards);
                const ext = fmt === 'anki' ? 'tsv' : 'csv';
                await platformAdapter.saveBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), {
                  suggestedName: `vocabulary.${ext}`,
                  mimeType: 'text/plain',
                  extension: `.${ext}`,
                });
                notify(t.common.success);
              }}
              onSwitchWorkspace={async (wsId) => {
                const target = workspaces.find((w) => w.id === wsId);
                if (target) await loadWorkspaceData(target);
              }}
              onCreateWorkspace={async (name) => {
                const { workspace } = await createWorkspace(name, t.editor.untitledDoc);
                setWorkspaces(await listWorkspaces());
                await loadWorkspaceData(workspace);
              }}
              onRestoreSnapshot={async (snap) => {
                if (!activeDoc) return;
                const restored: WorkingDocumentRecord = {
                  ...activeDoc,
                  content: structuredClone(snap.content),
                  wordCount: snap.wordCount,
                  updatedAt: Date.now(),
                };
                await saveWorkingDocument(restored);
                setWorkingDocs((prev) => prev.map((d) => (d.id === restored.id ? restored : d)));
                notify(`${t.common.restore}: ${snap.label}`);
              }}
              onRestoreTrash={async (trashId) => {
                await restoreTrashItem(trashId);
                await loadWorkspaceData(activeWorkspace);
                notify(t.common.restore);
              }}
              onEmptyTrash={async () => {
                await emptyWorkspaceTrash(activeWorkspace.id);
                setTrashItems([]);
              }}
              onOpenRecentFile={async (docId, name, lastPage) => {
                const already = tabs.find((tb) => tb.docId === docId);
                if (already) {
                  setActiveTabId(docId);
                  setScrollCommand({ docId, pageNumber: lastPage, nonce: Date.now() });
                  return;
                }
                const stored = await getSourceBlob(docId);
                if (stored) {
                  await openBytesAsDocument(stored.name, stored.mimeType, new Uint8Array(stored.bytes), {
                    existingDocId: stored.docId,
                    initialPage: lastPage,
                  });
                } else {
                  notify(`"${name}" — ${t.viewer.relinkSourceAction}`);
                  fileInputRef.current?.click();
                }
              }}
              onNotify={notify}
            />
            <div
              className="pane-splitter"
              role="separator"
              aria-orientation="vertical"
              onPointerDown={startSplitterDrag('left')}
            />
          </>
        )}

        {/* Center Multi-Tab Document Viewer */}
        {studioLayoutMode === 'split' && (
          <PdfViewerPane
            tabs={tabs}
            activeTab={activeTab}
            layoutMode={viewerLayout}
            nightReading={nightReading}
            annotations={annotations}
            sources={sources}
            citationStyle={citationStyle}
            activePulse={activePulse}
            scrollCommand={scrollCommand}
            getEditorHeadings={() => editorRef.current?.getHeadings() ?? []}
            onSelectTab={(nextDocId) => {
              // Phase 9/10: release decoded PDF.js page/font cache on backgrounded tab to keep multi-tab RAM bounded
              if (activeTab && activeTab.docId !== nextDocId && activeTab.pdf) {
                void activeTab.pdf.releaseInactiveMemory();
              }
              setActiveTabId(nextDocId);
            }}
            onCloseTab={(docId) => {
              setTabs((prev) => {
                const closing = prev.find((p) => p.docId === docId);
                if (closing?.previewImageUrl) URL.revokeObjectURL(closing.previewImageUrl);
                void closing?.pdf?.dispose();
                const remaining = prev.filter((p) => p.docId !== docId);
                if (activeTabId === docId) {
                  setActiveTabId(remaining[0]?.docId ?? null);
                }
                return remaining;
              });
            }}
            onUpdateTab={(docId, patch) => {
              setTabs((prev) => prev.map((tb) => (tb.docId === docId ? { ...tb, ...patch } : tb)));
              // Persist last-read page silently in workspace recentFiles
              if (patch.currentPage && activeWorkspace) {
                const updatedRecent = activeWorkspace.recentFiles.map((rf) =>
                  rf.docId === docId ? { ...rf, lastPage: patch.currentPage! } : rf,
                );
                const nextWs = { ...activeWorkspace, recentFiles: updatedRecent };
                setActiveWorkspace(nextWs);
                void saveWorkspace(nextWs);
              }
            }}
            onLayoutModeChange={setViewerLayout}
            onToggleNightReading={() => setNightReading((v) => !v)}
            onOpenFilePicker={() => fileInputRef.current?.click()}
            onOpenSamplePdf={() => void handleOpenSamplePdf()}
            onTransfer={(req: TransferRequest) => {
              setShowRightEditor(true);
              editorRef.current?.applyTransfer(req);
            }}
            onAddAnnotation={async (ann) => {
              const record: PdfAnnotationRecord = {
                ...ann,
                id: createId('ann'),
                workspaceId: activeWorkspace.id,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
              await saveAnnotation(record);
              setAnnotations(await listAnnotations(activeWorkspace.id));
              notify(t.editor.saved);
            }}
            matrixColumns={literatureMatrix?.columns ?? []}
            onSendToMatrix={async (text, sourceLink, columnId) => {
              if (!literatureMatrix) return;
              let updated = literatureMatrix;
              let targetRow = updated.rows.find(
                (r) => r.sourceDocId === sourceLink.sourceDocId || r.sourceDocName === sourceLink.sourceDocName,
              );
              if (!targetRow) {
                const srcMeta = sources.find((s) => s.fileHash === sourceLink.fileHash || s.fileName === sourceLink.sourceDocName);
                const newRowId = createId('row');
                const now = Date.now();
                targetRow = {
                  id: newRowId,
                  cells: {
                    author: srcMeta?.authors.join('; ') ?? '',
                    year: srcMeta?.year ?? '',
                    title: srcMeta?.title ?? sourceLink.sourceDocName,
                    sourcePage: `${sourceLink.sourceDocName}, s. ${sourceLink.pageNumber}`,
                  },
                  sourceDocId: sourceLink.sourceDocId,
                  sourceDocName: sourceLink.sourceDocName,
                  sourcePage: sourceLink.pageNumber,
                  createdAt: now,
                  updatedAt: now,
                };
                updated = { ...updated, rows: [...updated.rows, targetRow] };
              }
              updated = appendTextToMatrixCell(updated, targetRow.id, columnId, text, {
                docId: sourceLink.sourceDocId,
                docName: sourceLink.sourceDocName,
                pageNumber: sourceLink.pageNumber,
              });
              setLiteratureMatrix(updated);
              await saveLiteratureMatrix(updated);
              notify(`${t.researchSuite.matrixTitle}: ${t.common.success}`);
            }}
            onPinToBoard={async (text, sourceLink) => {
              if (!visualBoard) return;
              const idx = visualBoard.cards.length;
              const updated: VisualBoardRecord = {
                ...visualBoard,
                cards: [
                  ...visualBoard.cards,
                  {
                    id: createId('card'),
                    kind: 'quote',
                    title: sourceLink.citationLabel || `${sourceLink.sourceDocName} p.${sourceLink.pageNumber}`,
                    body: text,
                    color: 'blue',
                    x: 40 + (idx % 4) * 280,
                    y: 40 + Math.floor(idx / 4) * 190,
                    width: 260,
                    height: 165,
                    sourceLink,
                  },
                ],
                updatedAt: Date.now(),
              };
              setVisualBoard(updated);
              await saveVisualBoard(updated);
              notify(`${t.researchSuite.boardTitle}: ${t.common.success}`);
            }}
            onLookupGlossary={(word, sourceDocName, sourcePage) => {
              setGlossaryQuery({ word, sourceDocName, sourcePage });
              setShowLeftSidebar(true);
              setSidebarTab('vocabulary');
            }}
            onExternalLinkClick={(rawUrl) => {
              const res = validateSafeExternalUrl(rawUrl);
              if (!res.safe || !res.normalizedUrl) {
                notify(t.viewer.externalLinkBlocked);
                return;
              }
              setExternalLinkConfirm(res.normalizedUrl);
            }}
            onImportNonPdfToEditor={(tab) => {
              setShowRightEditor(true);
              if (tab.previewTableRows && tab.previewTableRows.length > 0) {
                editorRef.current?.applyTransfer({
                  mode: 'table',
                  tableRows: tab.previewTableRows,
                  target: { kind: 'end' },
                });
                return;
              }
              if (tab.formatId === 'csv' && tab.previewText) {
                const delim = tab.name.toLowerCase().endsWith('.tsv') ? '\t' : ',';
                const rows = parseDelimitedTable(tab.previewText, delim);
                if (rows.length > 0) {
                  editorRef.current?.applyTransfer({
                    mode: 'table',
                    tableRows: rows,
                    target: { kind: 'end' },
                  });
                  return;
                }
              }
              if (tab.previewImageUrl) {
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    editorRef.current?.insertImageDataUrl(reader.result, tab.name);
                  }
                };
                reader.readAsDataURL(new Blob([new Uint8Array(tab.bytes)], { type: tab.mimeType }));
              } else if (tab.previewHtml) {
                editorRef.current?.setHtmlContent(tab.previewHtml);
              } else if (tab.previewText) {
                editorRef.current?.applyTransfer({
                  mode: 'plain',
                  text: tab.previewText,
                  target: { kind: 'end' },
                });
              }
            }}
            onApplyEditedPdf={handleApplyEditedPdf}
            editModeToggleNonce={editModeToggleNonce}
            onNotify={notify}
          />
        )}

        {/* Right Word-Like Authoring Editor */}
        {showRightEditor && (
          <>
            {studioLayoutMode === 'split' && (
              <div
                className="pane-splitter"
                role="separator"
                aria-orientation="vertical"
                onPointerDown={startSplitterDrag('right')}
              />
            )}
            <WordEditorPane
              ref={editorRef}
              documents={workingDocs}
              activeDoc={activeDoc}
              saveStatus={saveStatus}
              viewMode={editorViewMode}
              isFocusMode={studioLayoutMode === 'focus-editor'}
              citationStyle={citationStyle}
              sources={sources}
              widthPx={studioLayoutMode === 'split' ? rightWidth : undefined}
              onSelectDoc={async (docId) => {
                setActiveDocId(docId);
                setSnapshots(await listDocumentSnapshots(docId));
              }}
              onCreateDoc={handleCreateWorkingDoc}
              onRenameDoc={(docId, title) => {
                setWorkingDocs((prev) =>
                  prev.map((d) => {
                    if (d.id !== docId) return d;
                    const updated = { ...d, title, updatedAt: Date.now() };
                    void saveWorkingDocument(updated);
                    return updated;
                  }),
                );
              }}
              onDeleteDoc={async (doc) => {
                await softDeleteWorkingDocument(doc);
                await loadWorkspaceData(activeWorkspace);
                notify(t.dialogs.deleteConfirmDesc);
              }}
              onContentChange={handleEditorContentChange}
              onPageSetupChange={(docId, pageSetup: PageSetupConfig) => {
                setWorkingDocs((prev) =>
                  prev.map((d) => {
                    if (d.id !== docId) return d;
                    const updated = { ...d, pageSetup, updatedAt: Date.now() };
                    void saveWorkingDocument(updated);
                    return updated;
                  }),
                );
              }}
              onToggleViewMode={() =>
                setEditorViewMode((m) => (m === 'paginated' ? 'continuous' : 'paginated'))
              }
              onToggleFocusMode={() =>
                setStudioLayoutMode((m) => (m === 'split' ? 'focus-editor' : 'split'))
              }
              onJumpToSource={(payload) => void handleJumpToSource(payload)}
              onNotify={notify}
            />
          </>
        )}
      </div>

      {/* Bottom Status Bar */}
      <footer className="status-bar">
        <div className="status-group">
          <span>
            <span className="status-dot" aria-hidden="true" /> {t.statusBar.offlineLocalOnly}
          </span>
          {activeTab?.pdf && (
            <>
              <span>
                {format(t.viewer.pageOf, {
                  current: activeTab.currentPage,
                  total: activeTab.pdf.numPages,
                })}
              </span>
              <span>
                {t.viewer.zoomLabel}: {Math.round(activeTab.zoom * 100)}%
              </span>
            </>
          )}
          {activeTaskLabel && (
            <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
              {activeTaskLabel}{' '}
              {activeTaskAbortRef.current && (
                <button
                  type="button"
                  className="btn-pill"
                  style={{ fontSize: '10.5px', minBlockSize: '20px', padding: '1px 6px' }}
                  onClick={() => activeTaskAbortRef.current?.abort()}
                >
                  {t.statusBar.cancelTask}
                </button>
              )}
            </span>
          )}
        </div>

        <div className="status-group">
          <span>
            {activeDoc.wordCount} {t.common.words} · {activeDoc.charCount} {t.common.characters}
          </span>
          <span>
            {saveStatus === 'saving'
              ? t.editor.saving
              : saveStatus === 'dirty'
                ? t.editor.unsavedChanges
                : t.editor.saved}
          </span>
        </div>
      </footer>

      {/* Drag & Drop Visual Overlay */}
      {isDraggingFiles && <div className="dropzone-overlay">{t.viewer.dropZoneTitle}</div>}

      {/* Non-blocking Toast */}
      {toast && (
        <div className="toast-banner" role="status">
          <span>{toast}</span>
        </div>
      )}

      {/* Centralized Polite ARIA Live Region */}
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Native <dialog> Modals */}
      <PdfToolsDialog
        open={pdfToolsDialog.open}
        initialTab={pdfToolsDialog.tab}
        activeTab={activeTab}
        onClose={() => setPdfToolsDialog((prev) => ({ ...prev, open: false }))}
        onOutputPdf={handleOutputPdfTool}
      />

      <Suspense fallback={null}>
        {ocrDialogOpen && (
          <OcrStudioDialog
            open={ocrDialogOpen}
            activeTab={activeTab}
            onClose={() => setOcrDialogOpen(false)}
            onOutputSearchablePdf={(bytes, name) => handleOutputPdfTool(bytes, name, true)}
            onTransferText={(text, sourceDocName, pageNumber) => {
              setShowRightEditor(true);
              editorRef.current?.applyTransfer({
                mode: 'with-source',
                text,
                sourceLink: {
                  sourceDocId: activeTab?.docId ?? '',
                  sourceDocName,
                  fileHash: activeTab?.fileHash ?? '',
                  pageNumber,
                  rects: [{ x: 0.06, y: 0.06, width: 0.88, height: 0.12 }],
                  quoteText: text,
                  transferredAt: Date.now(),
                  citationLabel: `[OCR] ${sourceDocName}, s. ${pageNumber}`,
                },
                target: { kind: 'end' },
              });
            }}
            onTransferTable={(rows, sourceDocName, pageNumber) => {
              setShowRightEditor(true);
              editorRef.current?.applyTransfer({
                mode: 'table',
                tableRows: rows,
                sourceLink: {
                  sourceDocId: activeTab?.docId ?? '',
                  sourceDocName,
                  fileHash: activeTab?.fileHash ?? '',
                  pageNumber,
                  rects: [{ x: 0.06, y: 0.06, width: 0.88, height: 0.2 }],
                  quoteText: `[OCR Table — ${sourceDocName}, s. ${pageNumber}]`,
                  transferredAt: Date.now(),
                  citationLabel: `[OCR] ${sourceDocName}, s. ${pageNumber}`,
                },
                target: { kind: 'end' },
              });
            }}
            onNotify={notify}
          />
        )}

        {matrixDialogOpen && literatureMatrix && (
          <LiteratureMatrixModal
            open={matrixDialogOpen}
            matrix={literatureMatrix}
            sources={sources}
            onClose={() => setMatrixDialogOpen(false)}
            onChangeMatrix={(updated) => {
              setLiteratureMatrix(updated);
              void saveLiteratureMatrix(updated);
            }}
            onJumpToSourceDoc={(docId, docName, pageNumber) => {
              void handleJumpToSource({
                sourceDocId: docId,
                sourceDocName: docName,
                fileHash: '',
                pageNumber,
                rects: [{ x: 0.08, y: 0.1, width: 0.84, height: 0.08 }],
                quoteText: '',
                transferredAt: Date.now(),
              });
            }}
            onNotify={notify}
          />
        )}

        {boardDialogOpen && visualBoard && (
          <VisualResearchBoardModal
            open={boardDialogOpen}
            board={visualBoard}
            onClose={() => setBoardDialogOpen(false)}
            onChangeBoard={(updated) => {
              setVisualBoard(updated);
              void saveVisualBoard(updated);
            }}
            onJumpToSource={(payload) => void handleJumpToSource(payload)}
            onNotify={notify}
          />
        )}

        {compareDialogOpen && (
          <DocumentCompareModal
            open={compareDialogOpen}
            tabs={tabs}
            workingDocs={workingDocs}
            onClose={() => setCompareDialogOpen(false)}
            onTransferText={(text) => {
              setShowRightEditor(true);
              editorRef.current?.applyTransfer({ mode: 'plain', text, target: { kind: 'end' } });
            }}
            onNotify={notify}
          />
        )}

        {formsSignDialogOpen && (
          <FormsSignDialog
            open={formsSignDialogOpen}
            activeTab={activeTab}
            onClose={() => setFormsSignDialogOpen(false)}
            onOutputPdf={handleOutputPdfTool}
            onNotify={notify}
          />
        )}

        {redactionDialogOpen && (
          <RedactionDialog
            open={redactionDialogOpen}
            activeTab={activeTab}
            onClose={() => setRedactionDialogOpen(false)}
            onOutputPdf={handleOutputPdfTool}
          />
        )}

        {batchDialogOpen && (
          <BatchManagerDialog
            open={batchDialogOpen}
            onClose={() => setBatchDialogOpen(false)}
            onNotify={notify}
          />
        )}

        {aiDialogOpen && (
          <AiAssistantDialog
            open={aiDialogOpen}
            activeTab={activeTab}
            onClose={() => setAiDialogOpen(false)}
            onApproveInsert={(aiOut) => {
              setShowRightEditor(true);
              editorRef.current?.applyTransfer({
                mode: 'with-source',
                text: aiOut.content,
                sourceLink: {
                  sourceDocId: activeTab?.docId ?? '',
                  sourceDocName: aiOut.sourceDocName,
                  fileHash: activeTab?.fileHash ?? '',
                  pageNumber: aiOut.sourcePage,
                  rects: [{ x: 0.06, y: 0.06, width: 0.88, height: 0.12 }],
                  quoteText: aiOut.content,
                  transferredAt: aiOut.generatedAt,
                  citationLabel: `[AI — ${aiOut.provider}/${aiOut.model}] ${aiOut.sourceDocName}, s. ${aiOut.sourcePage}`,
                },
                target: { kind: 'end' },
              });
              notify(t.common.success);
            }}
            onNotify={notify}
          />
        )}
      </Suspense>

      <SecurityInspectorDialog
        open={securityDialogOpen}
        activeTab={activeTab}
        onClose={() => setSecurityDialogOpen(false)}
        onOutputPdf={handleOutputPdfTool}
      />

      <SourceMetadataDialog
        source={editingSource}
        onClose={() => setEditingSource(null)}
        onSave={async (updated) => {
          await saveCitation(updated);
          setSources(await listCitations(activeWorkspace.id));
          notify(t.common.verified);
        }}
      />

      <CommandPaletteDialog
        open={commandPaletteOpen}
        commands={paletteCommands}
        onClose={() => setCommandPaletteOpen(false)}
      />

      <ConversionReportDialog report={conversionReport} onClose={() => setConversionReport(null)} />
      <AboutGuideDialog mode={aboutMode} onClose={() => setAboutMode(null)} />

      {/* Portable Workspace Backup Dialog */}
      <NativeModalDialog
        open={backupDialogOpen}
        title={t.menu.backupWorkspace}
        onClose={() => setBackupDialogOpen(false)}
        footer={
          <>
            <button type="button" className="btn-pill" onClick={() => setBackupDialogOpen(false)}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={async () => {
                setBackupDialogOpen(false);
                setActiveTaskLabel('Workspace Backup');
                try {
                  const archive = await exportWorkspaceArchive(activeWorkspace.id, backupIncludePdfs);
                  await platformAdapter.saveBlob(
                    new Blob([new Uint8Array(archive)], { type: 'application/zip' }),
                    {
                      suggestedName: `${activeWorkspace.name}${BRAND.projectFileExtension}`,
                      mimeType: 'application/zip',
                      extension: '.zip',
                    },
                  );
                  notify(t.common.success);
                } finally {
                  setActiveTaskLabel(null);
                }
              }}
            >
              {t.common.export}
            </button>
          </>
        }
      >
        <p style={{ margin: 0 }}>{t.dialogs.backupDesc}</p>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            checked={backupIncludePdfs}
            onChange={(e) => setBackupIncludePdfs(e.target.checked)}
          />
          {t.dialogs.backupIncludePdfs}
        </label>
      </NativeModalDialog>

      {/* External Link Safety Confirmation */}
      <NativeModalDialog
        open={Boolean(externalLinkConfirm)}
        title={t.viewer.externalLinkTitle}
        onClose={() => setExternalLinkConfirm(null)}
        footer={
          <>
            <button type="button" className="btn-pill" autoFocus onClick={() => setExternalLinkConfirm(null)}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                if (externalLinkConfirm) {
                  window.open(externalLinkConfirm, '_blank', 'noopener,noreferrer');
                }
                setExternalLinkConfirm(null);
              }}
            >
              {t.viewer.openExternalLink}
            </button>
          </>
        }
      >
        <p style={{ margin: 0 }}>{t.viewer.externalLinkWarning}</p>
        <code style={{ padding: '8px', background: 'var(--bg-surface-alt)', borderRadius: '6px', wordBreak: 'break-all' }}>
          {externalLinkConfirm}
        </code>
      </NativeModalDialog>

      {/* Remote Web PDF Link Fetch Consent */}
      <NativeModalDialog
        open={Boolean(remoteUrlConsent)}
        title={t.viewer.remoteUrlConsentTitle}
        onClose={() => setRemoteUrlConsent(null)}
        footer={
          <>
            <button type="button" className="btn-pill" autoFocus onClick={() => setRemoteUrlConsent(null)}>
              {t.common.cancel}
            </button>
            <button type="button" className="btn-primary" onClick={() => void handleFetchConsentedRemotePdf()}>
              {t.viewer.fetchRemotePdf}
            </button>
          </>
        }
      >
        <p style={{ margin: 0 }}>{t.viewer.remoteUrlConsentDesc}</p>
        <code style={{ padding: '8px', background: 'var(--bg-surface-alt)', borderRadius: '6px', wordBreak: 'break-all' }}>
          {remoteUrlConsent}
        </code>
      </NativeModalDialog>

      {/* Relocate Missing Source PDF Dialog */}
      <NativeModalDialog
        open={Boolean(relinkPrompt)}
        title={t.viewer.relinkSourceTitle}
        onClose={() => setRelinkPrompt(null)}
        footer={
          <>
            <button type="button" className="btn-pill" onClick={() => setRelinkPrompt(null)}>
              {t.common.cancel}
            </button>
            <button type="button" className="btn-primary" onClick={() => relinkInputRef.current?.click()}>
              {t.viewer.relinkSourceAction}
            </button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          {relinkPrompt ? format(t.viewer.relinkSourceDesc, { name: relinkPrompt.sourceDocName }) : ''}
        </p>
      </NativeModalDialog>
    </div>
  );
};

export const StudioApp: React.FC = () => {
  const [ready, setReady] = useState(false);
  const [initialLocale, setInitialLocale] = useState<LocaleCode>('tr-TR');
  const [initialTheme, setInitialTheme] = useState<ThemeMode>('system');

  useEffect(() => {
    (async () => {
      const [savedLocale, savedTheme] = await Promise.all([
        platformAdapter.getSetting<LocaleCode>('locale', 'tr-TR'),
        platformAdapter.getSetting<ThemeMode>('theme', 'system'),
      ]);
      setInitialLocale(savedLocale);
      setInitialTheme(savedTheme);
      setReady(true);
    })();
  }, []);

  if (!ready) return null;

  return (
    <I18nProvider
      initialLocale={initialLocale}
      onLocaleChange={(loc) => void platformAdapter.setSetting('locale', loc)}
    >
      <StudioInner
        initialTheme={initialTheme}
        onPersistTheme={(th) => void platformAdapter.setSetting('theme', th)}
      />
    </I18nProvider>
  );
};
