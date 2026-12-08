import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookMarked,
  BookOpen,
  Download,
  Edit3,
  FolderKanban,
  Highlighter,
  History,
  Languages,
  LayoutGrid,
  ListTree,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  searchPdfDocument,
  type OutlineNode,
  type PdfSearchHit,
} from '../../core/pdf/pdfViewerEngine';
import type {
  AnnotationColor,
  BookmarkRecord,
  CitationStyle,
  DocumentSnapshotRecord,
  IndexedLocalDocument,
  PdfAnnotationRecord,
  SourceMetadata,
  TrashItemRecord,
  VocabularyCardRecord,
  WorkspaceRecord,
} from '../../core/storage/types';
import { type LocalSearchHit } from '../../core/search/localFolderIndexer';
import { searchEngineRegistry } from '../../engines/searchRegistry';
import { formatBibliographyEntry } from '../../core/research/citationEngine';
import { lookupOfflineWord } from '../../core/research/glossary';
import type { OpenDocumentTab, SidebarTabId } from '../types';

interface LeftSidebarProps {
  activeTabId: SidebarTabId;
  widthPx: number;
  activeDocTab: OpenDocumentTab | null;
  bookmarks: BookmarkRecord[];
  annotations: PdfAnnotationRecord[];
  sources: SourceMetadata[];
  citationStyle: CitationStyle;
  vocabCards: VocabularyCardRecord[];
  glossaryQuery: { word: string; sourceDocName?: string; sourcePage?: number } | null;
  workspaces: WorkspaceRecord[];
  activeWorkspace: WorkspaceRecord;
  snapshots: DocumentSnapshotRecord[];
  trashItems: TrashItemRecord[];
  indexedDocs: IndexedLocalDocument[];
  onIndexLocalFiles: (files: FileList | File[], folderLabel: string) => Promise<void>;
  onClearLocalIndex: () => Promise<void>;
  onSelectTabId: (id: SidebarTabId) => void;
  onJumpToPage: (docId: string, pageNumber: number) => void;
  onAddBookmark: (title: string) => void;
  onDeleteBookmark: (id: string) => void;
  onDeleteAnnotation: (id: string) => void;
  onExportAnnotations: (format: 'md' | 'json') => void;
  onCitationStyleChange: (style: CitationStyle) => void;
  onEditSource: (source: SourceMetadata) => void;
  onAddManualSource: () => void;
  onDeleteSource: (id: string) => void;
  onImportReferences: () => void;
  onExportReferences: (format: 'bib' | 'ris' | 'csl') => void;
  onInsertBibliography: () => void;
  onSaveVocabCard: (card: Omit<VocabularyCardRecord, 'id' | 'workspaceId' | 'createdAt'>) => void;
  onDeleteVocabCard: (id: string) => void;
  onExportVocab: (format: 'anki' | 'csv') => void;
  onSwitchWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (name: string) => void;
  onRestoreSnapshot: (snap: DocumentSnapshotRecord) => void;
  onRestoreTrash: (trashId: string) => void;
  onEmptyTrash: () => void;
  onOpenRecentFile: (docId: string, name: string, lastPage: number) => void;
  onNotify: (msg: string) => void;
}

const LazyPageThumbnail: React.FC<{
  tab: OpenDocumentTab;
  pageNumber: number;
  isCurrent: boolean;
  onClick: () => void;
}> = ({ tab, pageNumber, isCurrent, onClick }) => {
  const wrapRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || rendered || !tab.pdf) return;
    if (typeof IntersectionObserver === 'undefined') {
      setRendered(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRendered(true);
          obs.disconnect();
        }
      },
      { rootMargin: '250px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [tab.pdf, rendered]);

  useEffect(() => {
    if (!rendered || !tab.pdf || !canvasRef.current) return;
    let cancelled = false;
    let cancelTask: (() => void) | null = null;
    (async () => {
      try {
        const page = await tab.pdf!.proxy.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const vp = page.getViewport({ scale: 0.22 });
        const canvas = canvasRef.current;
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        const task = page.render({ canvas, viewport: vp });
        cancelTask = () => {
          try {
            task.cancel();
          } catch {
            // Ignore
          }
        };
        await task.promise;
      } catch {
        // Ignore cancelled thumbnail renders
      }
    })();
    return () => {
      cancelled = true;
      cancelTask?.();
    };
  }, [rendered, tab.pdf, pageNumber]);

  return (
    <button
      ref={wrapRef}
      type="button"
      className={`thumb-item ${isCurrent ? 'active' : ''}`}
      onClick={onClick}
    >
      <canvas ref={canvasRef} className="thumb-canvas" width={120} height={168} />
      <span style={{ fontSize: '11px', fontWeight: 600 }}>{pageNumber}</span>
    </button>
  );
};

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTabId,
  widthPx,
  activeDocTab,
  bookmarks,
  annotations,
  sources,
  citationStyle,
  vocabCards,
  glossaryQuery,
  workspaces,
  activeWorkspace,
  snapshots,
  trashItems,
  indexedDocs,
  onIndexLocalFiles,
  onClearLocalIndex,
  onSelectTabId,
  onJumpToPage,
  onAddBookmark,
  onDeleteBookmark,
  onDeleteAnnotation,
  onExportAnnotations,
  onCitationStyleChange,
  onEditSource,
  onAddManualSource,
  onDeleteSource,
  onImportReferences,
  onExportReferences,
  onInsertBibliography,
  onSaveVocabCard,
  onDeleteVocabCard,
  onExportVocab,
  onSwitchWorkspace,
  onCreateWorkspace,
  onRestoreSnapshot,
  onRestoreTrash,
  onEmptyTrash,
  onOpenRecentFile,
  onNotify,
}) => {
  const { t, format } = useI18n();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [turkishAware, setTurkishAware] = useState(true);
  const [searchHits, setSearchHits] = useState<PdfSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);
  const [searchScope, setSearchScope] = useState<'doc' | 'folder'>('doc');
  const [folderTypeFilter, setFolderTypeFilter] = useState<'all' | 'pdf' | 'docx' | 'markdown' | 'txt' | 'html'>('all');
  const [folderAuthorFilter, setFolderAuthorFilter] = useState('');
  const [folderTitleOnly, setFolderTitleOnly] = useState(false);
  const [folderSearchHits, setFolderSearchHits] = useState<LocalSearchHit[]>([]);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (indexedDocs.length === 0) {
      setFolderSearchHits([]);
      void searchEngineRegistry.clear();
      return;
    }
    if (activeTabId !== 'search' || searchScope !== 'folder') return;

    const ctrl = new AbortController();
    let stale = false;

    void searchEngineRegistry
      .search(
        indexedDocs,
        {
          query: searchQuery,
          fileType: folderTypeFilter,
          authorFilter: folderAuthorFilter,
          titleOnly: folderTitleOnly,
          caseSensitive,
          wholeWord,
          turkishAware,
        },
        { signal: ctrl.signal },
      )
      .then((res) => {
        if (!stale && !ctrl.signal.aborted) {
          setFolderSearchHits(res.hits);
        }
      })
      .catch(() => {
        // Cancelled or superseded by a newer keystroke; ignore cleanly.
      });

    return () => {
      stale = true;
      ctrl.abort();
    };
  }, [
    activeTabId,
    searchScope,
    indexedDocs,
    searchQuery,
    folderTypeFilter,
    folderAuthorFilter,
    folderTitleOnly,
    caseSensitive,
    wholeWord,
    turkishAware,
  ]);

  // Bookmark & Workspace & Annotation Filter & Glossary inputs
  const [bookmarkTitle, setBookmarkTitle] = useState('');
  const [annColorFilter, setAnnColorFilter] = useState<AnnotationColor | 'all'>('all');
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [lookupInput, setLookupInput] = useState('');
  const [customMeaning, setCustomMeaning] = useState('');
  const [vocabCategory, setVocabCategory] = useState('Academic');
  const [speechRate, setSpeechRate] = useState(1.0);

  useEffect(() => {
    if (glossaryQuery?.word) {
      setLookupInput(glossaryQuery.word.split(/\s+/)[0] ?? glossaryQuery.word);
    }
  }, [glossaryQuery]);

  const runSearch = async () => {
    if (!activeDocTab?.pdf || !searchQuery.trim()) {
      setSearchHits([]);
      return;
    }
    searchAbortRef.current?.abort();
    const ctrl = new AbortController();
    searchAbortRef.current = ctrl;
    setSearching(true);
    try {
      const hits = await searchPdfDocument(activeDocTab.pdf.proxy, searchQuery, {
        caseSensitive,
        wholeWord,
        turkishAware,
        signal: ctrl.signal,
      });
      if (!ctrl.signal.aborted) {
        setSearchHits(hits);
      }
    } finally {
      if (!ctrl.signal.aborted) setSearching(false);
    }
  };

  const renderOutlineItems = (nodes: OutlineNode[], depth = 0): React.ReactNode =>
    nodes.map((node, idx) => (
      <div key={`${depth}-${idx}`} style={{ paddingInlineStart: `${depth * 12}px` }}>
        <button
          type="button"
          className="menu-item"
          disabled={!node.pageNumber}
          onClick={() => {
            if (activeDocTab && node.pageNumber) {
              onJumpToPage(activeDocTab.docId, node.pageNumber);
            }
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {node.title}
          </span>
          {node.pageNumber && <span className="menu-shortcut">{node.pageNumber}</span>}
        </button>
        {node.children.length > 0 && renderOutlineItems(node.children, depth + 1)}
      </div>
    ));

  const railItems: Array<{ id: SidebarTabId; label: string; icon: React.ReactNode }> = [
    { id: 'thumbnails', label: t.sidebar.thumbnails, icon: <LayoutGrid size={17} aria-hidden="true" /> },
    { id: 'outline', label: t.sidebar.outline, icon: <ListTree size={17} aria-hidden="true" /> },
    { id: 'bookmarks', label: t.sidebar.bookmarks, icon: <Bookmark size={17} aria-hidden="true" /> },
    { id: 'search', label: t.sidebar.search, icon: <Search size={17} aria-hidden="true" /> },
    { id: 'annotations', label: t.sidebar.annotations, icon: <Highlighter size={17} aria-hidden="true" /> },
    { id: 'sources', label: t.sidebar.sources, icon: <BookMarked size={17} aria-hidden="true" /> },
    { id: 'vocabulary', label: t.sidebar.vocabulary, icon: <Languages size={17} aria-hidden="true" /> },
    { id: 'workspaces', label: t.sidebar.workspaces, icon: <FolderKanban size={17} aria-hidden="true" /> },
  ];

  const activeLabel = railItems.find((i) => i.id === activeTabId)?.label ?? '';
  const glossaryHit = lookupInput.trim() ? lookupOfflineWord(lookupInput.trim()) : null;

  const filteredAnnotations =
    annColorFilter === 'all' ? annotations : annotations.filter((a) => a.color === annColorFilter);

  const speakWord = (word: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-US';
    u.rate = speechRate;
    window.speechSynthesis.speak(u);
  };

  return (
    <aside className="left-sidebar" style={{ width: `${widthPx}px` }} aria-label="Workspace Navigation">
      <nav className="sidebar-rail" aria-label="Sidebar Panels">
        {railItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`rail-btn ${activeTabId === item.id ? 'active' : ''}`}
            title={item.label}
            aria-label={item.label}
            aria-pressed={activeTabId === item.id}
            onClick={() => onSelectTabId(item.id)}
          >
            {item.icon}
          </button>
        ))}
      </nav>

      <div className="sidebar-content">
        <div className="sidebar-header">
          <span>{activeLabel}</span>
        </div>

        <div className="sidebar-scroll">
          {/* 1. Thumbnails */}
          {activeTabId === 'thumbnails' && (
            <>
              {!activeDocTab?.pdf ? (
                <p style={{ color: 'var(--text-muted)' }}>{t.sidebar.noDocumentOpen}</p>
              ) : (
                Array.from({ length: activeDocTab.pdf.numPages }, (_, i) => i + 1).map((pageNum) => (
                  <LazyPageThumbnail
                    key={`${activeDocTab.docId}-thumb-${pageNum}`}
                    tab={activeDocTab}
                    pageNumber={pageNum}
                    isCurrent={activeDocTab.currentPage === pageNum}
                    onClick={() => onJumpToPage(activeDocTab.docId, pageNum)}
                  />
                ))
              )}
            </>
          )}

          {/* 2. Outline / TOC */}
          {activeTabId === 'outline' && (
            <>
              {!activeDocTab?.pdf ? (
                <p style={{ color: 'var(--text-muted)' }}>{t.sidebar.noDocumentOpen}</p>
              ) : activeDocTab.pdf.outline.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>{t.sidebar.noOutline}</p>
              ) : (
                renderOutlineItems(activeDocTab.pdf.outline)
              )}
            </>
          )}

          {/* 3. Bookmarks */}
          {activeTabId === 'bookmarks' && (
            <>
              {activeDocTab?.pdf && (
                <div style={{ display: 'flex', gap: '4px' }}>
                  <input
                    type="text"
                    style={{ flex: 1, padding: '5px 7px' }}
                    placeholder={t.sidebar.bookmarkTitlePlaceholder}
                    value={bookmarkTitle}
                    onChange={(e) => setBookmarkTitle(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      onAddBookmark(
                        bookmarkTitle.trim() || `${activeDocTab.name} — ${t.common.page} ${activeDocTab.currentPage}`,
                      );
                      setBookmarkTitle('');
                    }}
                  >
                    <Plus size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
              {bookmarks.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>{t.sidebar.noBookmarks}</p>
              ) : (
                bookmarks.map((bm) => (
                  <div key={bm.id} className="sidebar-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="menu-item"
                        style={{ padding: '2px 4px', fontWeight: 600 }}
                        onClick={() => onJumpToPage(bm.docId, bm.pageNumber)}
                      >
                        {bm.title}
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        aria-label={t.common.delete}
                        onClick={() => onDeleteBookmark(bm.id)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {bm.docName} · {t.common.page} {bm.pageNumber}
                    </span>
                  </div>
                ))
              )}
            </>
          )}

          {/* 4. Document & Local Multi-Folder Search */}
          {activeTabId === 'search' && (
            <>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  className={searchScope === 'doc' ? 'btn-primary' : 'btn-pill'}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setSearchScope('doc')}
                >
                  {t.researchSuite.docSearchTab}
                </button>
                <button
                  type="button"
                  className={searchScope === 'folder' ? 'btn-primary' : 'btn-pill'}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setSearchScope('folder')}
                >
                  {t.researchSuite.folderSearchTab} ({indexedDocs.length})
                </button>
              </div>

              <div style={{ display: 'flex', gap: '4px' }}>
                <input
                  type="search"
                  style={{ flex: 1, padding: '6px 8px' }}
                  placeholder={t.sidebar.searchPlaceholder}
                  aria-label={t.sidebar.searchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchScope === 'doc') void runSearch();
                  }}
                />
                {searchScope === 'doc' && (
                  <button type="button" className="btn-primary" onClick={() => void runSearch()}>
                    <Search size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                <input
                  type="checkbox"
                  checked={caseSensitive}
                  onChange={(e) => setCaseSensitive(e.target.checked)}
                />
                {t.sidebar.caseSensitive}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                <input
                  type="checkbox"
                  checked={wholeWord}
                  onChange={(e) => setWholeWord(e.target.checked)}
                />
                {t.sidebar.wholeWord}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                <input
                  type="checkbox"
                  checked={turkishAware}
                  onChange={(e) => setTurkishAware(e.target.checked)}
                />
                {t.sidebar.turkishAware}
              </label>

              {searchScope === 'doc' ? (
                <>
                  {searching && <p style={{ color: 'var(--text-muted)' }}>{t.common.loading}</p>}
                  {!searching && searchQuery.trim() && (
                    <div style={{ fontSize: '12px', fontWeight: 600 }}>
                      {searchHits.length > 0
                        ? format(t.sidebar.searchResultsCount, { count: searchHits.length })
                        : t.sidebar.noSearchResults}
                    </div>
                  )}
                  {searchHits.map((hit, idx) => (
                    <button
                      key={`${hit.pageNumber}-${hit.matchIndex}-${idx}`}
                      type="button"
                      className="sidebar-card"
                      style={{ textAlign: 'start' }}
                      onClick={() => activeDocTab && onJumpToPage(activeDocTab.docId, hit.pageNumber)}
                    >
                      <span className="badge">
                        {t.common.page} {hit.pageNumber}
                      </span>
                      <span style={{ fontSize: '12px', lineHeight: 1.4 }}>{hit.snippet}</span>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <input
                    ref={folderInputRef}
                    type="file"
                    multiple
                    {...({ webkitdirectory: '' } as Record<string, string>)}
                    hidden
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        const firstRel = (e.target.files[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
                        const label = firstRel ? firstRel.split('/')[0] : 'Local Folder';
                        void onIndexLocalFiles(e.target.files, label);
                      }
                      e.target.value = '';
                    }}
                  />
                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => folderInputRef.current?.click()}
                    >
                      <Upload size={13} aria-hidden="true" /> {t.researchSuite.indexFolderBtn}
                    </button>
                    {indexedDocs.length > 0 && (
                      <button
                        type="button"
                        className="btn-pill"
                        onClick={() => void onClearLocalIndex()}
                      >
                        {t.researchSuite.clearIndexBtn}
                      </button>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted)' }}>
                    {t.researchSuite.folderConsentNote}
                  </p>
                  <div style={{ display: 'flex', gap: '5px' }}>
                    <select
                      aria-label={t.researchSuite.filterAllTypes}
                      value={folderTypeFilter}
                      onChange={(e) =>
                        setFolderTypeFilter(e.target.value as 'all' | 'pdf' | 'docx' | 'markdown' | 'txt' | 'html')
                      }
                      style={{ padding: '4px 6px', fontSize: '12px' }}
                    >
                      <option value="all">{t.researchSuite.filterAllTypes}</option>
                      <option value="pdf">PDF</option>
                      <option value="docx">DOCX</option>
                      <option value="markdown">Markdown</option>
                      <option value="txt">TXT</option>
                      <option value="html">HTML</option>
                    </select>
                    <input
                      type="text"
                      placeholder={t.researchSuite.authorFilterPlaceholder}
                      value={folderAuthorFilter}
                      onChange={(e) => setFolderAuthorFilter(e.target.value)}
                      style={{ flex: 1, padding: '4px 6px', fontSize: '12px' }}
                    />
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                    <input
                      type="checkbox"
                      checked={folderTitleOnly}
                      onChange={(e) => setFolderTitleOnly(e.target.checked)}
                    />
                    {t.researchSuite.titleOnly}
                  </label>
                  <div style={{ fontSize: '11.5px', fontWeight: 600 }}>
                    {format(t.researchSuite.indexedDocsCount, { count: indexedDocs.length })}
                  </div>
                  {folderSearchHits.map((hit) => (
                    <div key={hit.doc.id} className="sidebar-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '12px' }}>{hit.doc.title || hit.doc.fileName}</strong>
                        <span className="badge">{hit.matchCount}×</span>
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {hit.doc.relativePath} {hit.doc.author ? `· ${hit.doc.author}` : ''}
                      </span>
                      {hit.snippets.map((s, idx) => (
                        <div key={idx} style={{ fontSize: '11.5px', lineHeight: 1.4 }}>
                          {s.pageNumber ? <strong>[p.{s.pageNumber}] </strong> : null}
                          {s.snippet}
                        </div>
                      ))}
                    </div>
                  ))}
                </>
              )}
            </>
          )}

          {/* 5. Annotations & Highlights */}
          {activeTabId === 'annotations' && (
            <>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                <select
                  aria-label={t.sidebar.filterAllColors}
                  value={annColorFilter}
                  onChange={(e) => setAnnColorFilter(e.target.value as AnnotationColor | 'all')}
                  style={{ flex: 1, padding: '4px 6px' }}
                >
                  <option value="all">{t.sidebar.filterAllColors}</option>
                  <option value="yellow">Yellow</option>
                  <option value="green">Green</option>
                  <option value="blue">Blue</option>
                  <option value="pink">Pink</option>
                  <option value="orange">Orange</option>
                </select>
                <button type="button" className="btn-pill" onClick={() => onExportAnnotations('md')}>
                  MD
                </button>
                <button type="button" className="btn-pill" onClick={() => onExportAnnotations('json')}>
                  JSON
                </button>
              </div>
              {filteredAnnotations.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>{t.sidebar.noAnnotations}</p>
              ) : (
                filteredAnnotations.map((ann) => (
                  <div key={ann.id} className="sidebar-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="badge"
                        style={{ border: 0 }}
                        onClick={() => onJumpToPage(ann.docId, ann.pageNumber)}
                      >
                        {ann.docName} · p.{ann.pageNumber}
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        aria-label={t.common.delete}
                        onClick={() => onDeleteAnnotation(ann.id)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                    {ann.selectedText && (
                      <p style={{ margin: 0, fontSize: '12px', fontStyle: 'italic' }}>
                        “{ann.selectedText.slice(0, 180)}”
                      </p>
                    )}
                    {ann.noteText && <p style={{ margin: 0, fontSize: '12px', fontWeight: 600 }}>{ann.noteText}</p>}
                  </div>
                ))
              )}
            </>
          )}

          {/* 6. Academic Sources & Citations */}
          {activeTabId === 'sources' && (
            <>
              <label className="field-label">
                {t.menu.citationStyle}
                <select
                  value={citationStyle}
                  onChange={(e) => onCitationStyleChange(e.target.value as CitationStyle)}
                >
                  <option value="apa7">APA 7</option>
                  <option value="mla">MLA</option>
                  <option value="chicago">Chicago</option>
                  <option value="harvard">Harvard</option>
                  <option value="ieee">IEEE</option>
                  <option value="vancouver">Vancouver</option>
                </select>
              </label>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                <button type="button" className="btn-primary" onClick={onAddManualSource}>
                  <Plus size={13} aria-hidden="true" />
                  {t.sidebar.addSourceManual}
                </button>
                <button type="button" className="btn-pill" onClick={onImportReferences}>
                  <Upload size={13} aria-hidden="true" />
                  {t.common.import}
                </button>
                <button type="button" className="btn-pill" onClick={onInsertBibliography}>
                  {t.menu.insertBibliography}
                </button>
              </div>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                <button type="button" className="btn-pill" onClick={() => onExportReferences('bib')}>
                  <Download size={12} aria-hidden="true" /> {t.sidebar.exportBibtex}
                </button>
                <button type="button" className="btn-pill" onClick={() => onExportReferences('ris')}>
                  <Download size={12} aria-hidden="true" /> {t.sidebar.exportRis}
                </button>
                <button type="button" className="btn-pill" onClick={() => onExportReferences('csl')}>
                  <Download size={12} aria-hidden="true" /> {t.sidebar.exportCslJson}
                </button>
              </div>

              {sources.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>{t.sidebar.noSources}</p>
              ) : (
                sources.map((src, idx) => (
                  <div key={src.id} className="sidebar-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                      <span
                        className={`badge ${src.verificationStatus === 'verified' ? 'badge-ok' : 'badge-warn'}`}
                      >
                        {src.verificationStatus === 'verified' ? t.common.verified : t.common.autoDetected}
                      </span>
                      <div>
                        <button
                          type="button"
                          className="btn-icon"
                          title={t.sidebar.verifyMetadata}
                          aria-label={t.sidebar.verifyMetadata}
                          onClick={() => onEditSource(src)}
                        >
                          <Edit3 size={13} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          aria-label={t.common.delete}
                          onClick={() => onDeleteSource(src.id)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <strong style={{ fontSize: '12.5px' }}>{src.title || src.fileName}</strong>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                      {formatBibliographyEntry(src, citationStyle, idx + 1)}
                    </div>
                    <button
                      type="button"
                      className="btn-pill"
                      style={{ alignSelf: 'flex-start', fontSize: '11px' }}
                      onClick={async () => {
                        await navigator.clipboard.writeText(formatBibliographyEntry(src, citationStyle, idx + 1));
                        onNotify(t.common.copied);
                      }}
                    >
                      {t.common.copy}
                    </button>
                  </div>
                ))
              )}
            </>
          )}

          {/* 7. Offline EN-TR Glossary & Vocabulary Flashcards */}
          {activeTabId === 'vocabulary' && (
            <>
              <div style={{ display: 'flex', gap: '4px' }}>
                <input
                  type="search"
                  style={{ flex: 1, padding: '6px 8px' }}
                  placeholder="English academic word (e.g. empirical)..."
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                />
                {lookupInput.trim() && (
                  <button
                    type="button"
                    className="btn-icon"
                    title={t.selectionMenu.readAloud}
                    aria-label={t.selectionMenu.readAloud}
                    onClick={() => speakWord(lookupInput.trim())}
                  >
                    <Volume2 size={15} aria-hidden="true" />
                  </button>
                )}
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px' }}>
                {t.glossary.speechRate}: {speechRate.toFixed(1)}×
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.1}
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                />
              </label>

              {lookupInput.trim() && glossaryHit && (
                <div className="sidebar-card" style={{ borderColor: 'var(--accent)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>
                      {glossaryHit.word} <span style={{ color: 'var(--text-muted)' }}>{glossaryHit.pronunciation}</span>
                    </strong>
                    <span className="badge">{glossaryHit.partOfSpeech}</span>
                  </div>
                  <div style={{ fontWeight: 600, color: 'var(--accent)' }}>{glossaryHit.turkishMeaning}</div>
                  <div style={{ fontSize: '11.5px' }}>{glossaryHit.example}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {t.glossary.synonyms}: {glossaryHit.synonyms.join(', ')}
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      onSaveVocabCard({
                        word: glossaryHit.word,
                        baseForm: glossaryHit.baseForm,
                        partOfSpeech: glossaryHit.partOfSpeech,
                        turkishMeaning: glossaryHit.turkishMeaning,
                        pronunciation: glossaryHit.pronunciation,
                        example: glossaryHit.example,
                        synonyms: glossaryHit.synonyms,
                        category: vocabCategory || 'Academic',
                        sourceDocName: glossaryQuery?.sourceDocName,
                        sourcePage: glossaryQuery?.sourcePage,
                      });
                    }}
                  >
                    {t.glossary.saveToFlashcards}
                  </button>
                </div>
              )}

              {lookupInput.trim() && !glossaryHit && (
                <div className="sidebar-card">
                  <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                    {t.glossary.notInOfflineDict}
                  </p>
                  <input
                    type="text"
                    placeholder={t.glossary.customTranslationPlaceholder}
                    value={customMeaning}
                    onChange={(e) => setCustomMeaning(e.target.value)}
                    style={{ padding: '5px 7px' }}
                  />
                  <input
                    type="text"
                    placeholder={t.glossary.categoryPlaceholder}
                    value={vocabCategory}
                    onChange={(e) => setVocabCategory(e.target.value)}
                    style={{ padding: '5px 7px' }}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={!customMeaning.trim()}
                    onClick={() => {
                      onSaveVocabCard({
                        word: lookupInput.trim(),
                        baseForm: lookupInput.trim().toLowerCase(),
                        partOfSpeech: 'custom',
                        turkishMeaning: customMeaning.trim(),
                        synonyms: [],
                        category: vocabCategory.trim() || 'Academic',
                        sourceDocName: glossaryQuery?.sourceDocName,
                        sourcePage: glossaryQuery?.sourcePage,
                      });
                      setCustomMeaning('');
                    }}
                  >
                    {t.glossary.saveToFlashcards}
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button type="button" className="btn-pill" onClick={() => onExportVocab('anki')}>
                  <Download size={12} aria-hidden="true" /> {t.sidebar.exportAnkiTsv}
                </button>
                <button type="button" className="btn-pill" onClick={() => onExportVocab('csv')}>
                  <Download size={12} aria-hidden="true" /> {t.sidebar.exportVocabCsv}
                </button>
              </div>

              {vocabCards.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>{t.sidebar.noVocabCards}</p>
              ) : (
                vocabCards.map((card) => (
                  <div key={card.id} className="sidebar-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{card.word}</strong>
                      <button
                        type="button"
                        className="btn-icon"
                        aria-label={t.common.delete}
                        onClick={() => onDeleteVocabCard(card.id)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                    <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{card.turkishMeaning}</span>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {card.category} {card.sourceDocName ? `· ${card.sourceDocName}` : ''}
                    </span>
                  </div>
                ))
              )}
            </>
          )}

          {/* 8. Workspaces, Recent Files, Version Snapshots & Recovery Trash */}
          {activeTabId === 'workspaces' && (
            <>
              <div style={{ display: 'flex', gap: '4px' }}>
                <input
                  type="text"
                  style={{ flex: 1, padding: '5px 7px' }}
                  placeholder={t.sidebar.workspaceNamePlaceholder}
                  value={newWorkspaceName}
                  onChange={(e) => setNewWorkspaceName(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    if (newWorkspaceName.trim()) {
                      onCreateWorkspace(newWorkspaceName.trim());
                      setNewWorkspaceName('');
                    }
                  }}
                >
                  <Plus size={14} aria-hidden="true" />
                </button>
              </div>

              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  className="sidebar-card"
                  style={{
                    textAlign: 'start',
                    borderColor: ws.id === activeWorkspace.id ? 'var(--accent)' : undefined,
                  }}
                  onClick={() => onSwitchWorkspace(ws.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{ws.name}</strong>
                    {ws.id === activeWorkspace.id && <span className="badge">{t.sidebar.activeWorkspace}</span>}
                  </div>
                </button>
              ))}

              {/* Recent Documents */}
              <h2 style={{ fontSize: '12px', margin: '8px 0 2px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <BookOpen size={13} aria-hidden="true" /> {t.sidebar.recentDocuments}
              </h2>
              {activeWorkspace.recentFiles.length === 0 ? (
                <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--text-muted)' }}>{t.common.none}</p>
              ) : (
                activeWorkspace.recentFiles.map((rf) => (
                  <button
                    key={rf.docId}
                    type="button"
                    className="sidebar-card"
                    style={{ textAlign: 'start' }}
                    onClick={() => onOpenRecentFile(rf.docId, rf.name, rf.lastPage)}
                  >
                    <strong style={{ fontSize: '12px' }}>{rf.name}</strong>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {t.common.page} {rf.lastPage}
                    </span>
                  </button>
                ))
              )}

              {/* Version Snapshots */}
              <h2 style={{ fontSize: '12px', margin: '8px 0 2px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <History size={13} aria-hidden="true" /> {t.sidebar.versionHistory}
              </h2>
              {snapshots.length === 0 ? (
                <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--text-muted)' }}>{t.sidebar.noSnapshots}</p>
              ) : (
                snapshots.map((snap) => (
                  <div key={snap.id} className="sidebar-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '11.5px' }}>{snap.label}</strong>
                      <button
                        type="button"
                        className="btn-pill"
                        style={{ fontSize: '11px' }}
                        onClick={() => onRestoreSnapshot(snap)}
                      >
                        <RotateCcw size={11} aria-hidden="true" /> {t.common.restore}
                      </button>
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {new Date(snap.createdAt).toLocaleString()} · {snap.wordCount} {t.common.words}
                    </span>
                  </div>
                ))
              )}

              {/* Recovery Trash */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                <h2 style={{ fontSize: '12px', margin: 0, display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Trash2 size={13} aria-hidden="true" /> {t.sidebar.trashBin}
                </h2>
                {trashItems.length > 0 && (
                  <button type="button" className="btn-pill" style={{ fontSize: '11px' }} onClick={onEmptyTrash}>
                    {t.sidebar.emptyTrash}
                  </button>
                )}
              </div>
              {trashItems.length === 0 ? (
                <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--text-muted)' }}>{t.sidebar.noTrashItems}</p>
              ) : (
                trashItems.map((tr) => (
                  <div key={tr.id} className="sidebar-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '12px', fontWeight: 600 }}>{tr.title}</span>
                      <button
                        type="button"
                        className="btn-pill"
                        style={{ fontSize: '11px' }}
                        onClick={() => onRestoreTrash(tr.id)}
                      >
                        {t.common.restore}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
