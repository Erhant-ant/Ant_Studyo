import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import type { JSONContent } from '@tiptap/core';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookMarked,
  Columns2,
  Eraser,
  FilePlus2,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  ListTree,
  Maximize2,
  Minimize2,
  Printer,
  Quote,
  Redo2,
  Search,
  SeparatorHorizontal,
  Settings2,
  Strikethrough,
  Subscript as SubIcon,
  Superscript as SupIcon,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { SourceQuoteNode } from './SourceQuoteNode';
import { PageBreakNode } from './PageBreakNode';
import { useI18n } from '../../i18n';
import {
  DEFAULT_PAGE_SETUP,
  type CitationStyle,
  type PageSetupConfig,
  type SourceLinkPayload,
  type SourceMetadata,
  type WorkingDocumentRecord,
} from '../../core/storage/types';
import { formatBibliographyEntry, sortSourcesAlphabetically } from '../../core/research/citationEngine';
import { countEditorStats } from '../../core/export/documentExporters';
import { sanitizeSvgToString } from '../../core/security/htmlSanitizer';
import { validateSafeExternalUrl } from '../../core/security/urlGuard';
import type { EditorHeadingItem, EditorViewMode, TransferRequest } from '../types';

export interface WordEditorHandle {
  applyTransfer: (req: TransferRequest) => void;
  getHeadings: () => EditorHeadingItem[];
  getJson: () => JSONContent;
  getHtml: () => string;
  setHtmlContent: (html: string, targetDocId?: string) => void;
  insertTable: () => void;
  insertImageDataUrl: (dataUrl: string, alt?: string) => void;
  insertFootnote: (text: string) => void;
  insertToc: () => void;
  insertBibliography: (sources: SourceMetadata[], style: CitationStyle) => void;
  insertPageBreak: () => void;
  undo: () => void;
  redo: () => void;
  openFindReplace: () => void;
}

interface WordEditorPaneProps {
  documents: WorkingDocumentRecord[];
  activeDoc: WorkingDocumentRecord;
  saveStatus: 'saved' | 'saving' | 'dirty';
  viewMode: EditorViewMode;
  isFocusMode: boolean;
  citationStyle: CitationStyle;
  sources: SourceMetadata[];
  widthPx?: number;
  onSelectDoc: (docId: string) => void;
  onCreateDoc: (initialTitle?: string) => WorkingDocumentRecord;
  onRenameDoc: (docId: string, newTitle: string) => void;
  onDeleteDoc: (doc: WorkingDocumentRecord) => void;
  onContentChange: (docId: string, json: JSONContent, wordCount: number, charCount: number) => void;
  onPageSetupChange: (docId: string, setup: PageSetupConfig) => void;
  onToggleViewMode: () => void;
  onToggleFocusMode: () => void;
  onJumpToSource: (payload: SourceLinkPayload) => void;
  onNotify: (msg: string) => void;
}

const FONT_FAMILIES = [
  { label: 'Segoe UI', value: 'Segoe UI, system-ui, sans-serif' },
  { label: 'Georgia (Serif)', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Calibri / Sans', value: 'Calibri, Arial, sans-serif' },
  { label: 'Consolas (Mono)', value: 'Consolas, monospace' },
];

const FONT_SIZES = ['10pt', '11pt', '12pt', '14pt', '16pt', '18pt', '22pt', '26pt'];

export const WordEditorPane = forwardRef<WordEditorHandle, WordEditorPaneProps>(
  (
    {
      documents,
      activeDoc,
      saveStatus,
      viewMode,
      isFocusMode,
      citationStyle,
      sources,
      widthPx,
      onSelectDoc,
      onCreateDoc,
      onRenameDoc,
      onDeleteDoc,
      onContentChange,
      onPageSetupChange,
      onToggleViewMode,
      onToggleFocusMode,
      onJumpToSource,
      onNotify,
    },
    ref,
  ) => {
    const { t } = useI18n();
    const [showFindBar, setShowFindBar] = useState(false);
    const [findQuery, setFindQuery] = useState('');
    const [replaceQuery, setReplaceQuery] = useState('');
    const [showPageSetup, setShowPageSetup] = useState(false);
    const [footnoteDraft, setFootnoteDraft] = useState('');
    const [showFootnoteInput, setShowFootnoteInput] = useState(false);

    const imageInputRef = useRef<HTMLInputElement | null>(null);
    const activeDocIdRef = useRef(activeDoc.id);
    const onJumpRef = useRef(onJumpToSource);
    onJumpRef.current = onJumpToSource;
    const isSyncingDocRef = useRef(false);

    const extensions = useMemo(
      () => [
        StarterKit.configure({
          heading: { levels: [1, 2, 3, 4, 5, 6] },
        }),
        Underline,
        TextStyleKit,
        TextAlign.configure({ types: ['heading', 'paragraph'] }),
        Highlight.configure({ multicolor: true }),
        Subscript,
        Superscript,
        TableKit.configure({
          table: { resizable: true },
        }),
        Image.configure({ inline: false, allowBase64: true }),
        Link.configure({
          openOnClick: false,
          protocols: ['http', 'https', 'mailto'],
          isAllowedUri: (url) => validateSafeExternalUrl(url).safe,
          HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
        }),
        PageBreakNode,
        SourceQuoteNode.configure({
          onJumpToSource: (payload) => onJumpRef.current(payload),
          jumpLabel: t.editor.jumpToSource,
        }),
      ],
      [t.editor.jumpToSource],
    );

    const editor = useEditor({
      extensions,
      content: activeDoc.content,
      onUpdate: ({ editor: ed }) => {
        if (isSyncingDocRef.current) return;
        const json = ed.getJSON();
        const stats = countEditorStats(json);
        onContentChange(activeDocIdRef.current, json, stats.words, stats.chars);
      },
    });

    // Synchronize editor when active working document changes (or snapshot restored)
    useEffect(() => {
      if (!editor) return;
      if (activeDocIdRef.current !== activeDoc.id) {
        activeDocIdRef.current = activeDoc.id;
        isSyncingDocRef.current = true;
        editor.commands.setContent(activeDoc.content, { emitUpdate: false });
        isSyncingDocRef.current = false;
      }
    }, [editor, activeDoc.id, activeDoc.content]);

    // Also allow external snapshot restore on same doc id
    const lastUpdatedRef = useRef(activeDoc.updatedAt);
    useEffect(() => {
      if (!editor) return;
      if (activeDoc.updatedAt - lastUpdatedRef.current > 0 && activeDoc.id === activeDocIdRef.current) {
        const currentSerialized = JSON.stringify(editor.getJSON());
        const incomingSerialized = JSON.stringify(activeDoc.content);
        if (currentSerialized !== incomingSerialized) {
          isSyncingDocRef.current = true;
          editor.commands.setContent(activeDoc.content, { emitUpdate: false });
          isSyncingDocRef.current = false;
        }
      }
      lastUpdatedRef.current = activeDoc.updatedAt;
    }, [editor, activeDoc.updatedAt, activeDoc.content, activeDoc.id]);

    const getHeadings = (): EditorHeadingItem[] => {
      if (!editor) return [];
      const list: EditorHeadingItem[] = [];
      let idx = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading') {
          list.push({
            index: idx++,
            level: Number(node.attrs.level ?? 1),
            text: node.textContent.trim() || `H${node.attrs.level}`,
            pos: pos + node.nodeSize,
          });
        }
      });
      return list;
    };

    const insertNodesAtTarget = (nodes: JSONContent | JSONContent[], target: TransferRequest['target']) => {
      if (!editor) return;
      const contentArr = Array.isArray(nodes) ? nodes : [nodes];

      if (target.kind === 'new-doc') {
        const created = onCreateDoc();
        activeDocIdRef.current = created.id;
        editor.commands.setContent({ type: 'doc', content: contentArr }, { emitUpdate: true });
        return;
      }

      const docSize = editor.state.doc.content.size;
      if (target.kind === 'start') {
        editor.chain().insertContentAt(0, contentArr).run();
      } else if (target.kind === 'end') {
        editor.chain().insertContentAt(docSize, contentArr).run();
      } else if (target.kind === 'heading') {
        const headings = getHeadings();
        const hit = headings[target.headingIndex];
        const insertPos = hit ? Math.min(hit.pos, docSize) : docSize;
        editor.chain().insertContentAt(insertPos, contentArr).run();
      } else {
        // At current cursor position (or end if editor hasn't been focused yet)
        const pos = editor.state.selection.to;
        if (pos <= 1 && docSize > 2) {
          editor.chain().insertContentAt(docSize, contentArr).run();
        } else {
          editor.chain().insertContentAt(pos, contentArr).run();
        }
      }
    };

    const applyTransfer = (req: TransferRequest) => {
      if (!editor) return;

      if (req.mode === 'image' && req.imageDataUrl) {
        const nodes: JSONContent[] = [
          {
            type: 'image',
            attrs: {
              src: req.imageDataUrl,
              alt: req.sourceLink
                ? `${req.sourceLink.sourceDocName} p.${req.sourceLink.pageNumber}`
                : 'Captured PDF region',
            },
          },
        ];
        if (req.sourceLink) {
          nodes.push({
            type: 'sourceQuote',
            attrs: {
              ...req.sourceLink,
              quoteText: req.sourceLink.quoteText || `[Visual Capture — Page ${req.sourceLink.pageNumber}]`,
            },
          });
        }
        insertNodesAtTarget(nodes, req.target);
        onNotify(t.editor.citationInserted);
        return;
      }

      if (req.mode === 'table' && req.tableRows && req.tableRows.length > 0) {
        const tableNode: JSONContent = {
          type: 'table',
          content: req.tableRows.map((row, rIdx) => ({
            type: 'tableRow',
            content: row.map((cell) => ({
              type: rIdx === 0 ? 'tableHeader' : 'tableCell',
              content: [{ type: 'paragraph', content: cell ? [{ type: 'text', text: cell }] : [] }],
            })),
          })),
        };
        const nodes: JSONContent[] = [tableNode];
        if (req.sourceLink) {
          nodes.push({
            type: 'sourceQuote',
            attrs: {
              ...req.sourceLink,
              quoteText: req.sourceLink.quoteText || `[Table Capture — Page ${req.sourceLink.pageNumber}]`,
            },
          });
        }
        insertNodesAtTarget(nodes, req.target);
        onNotify(t.editor.citationInserted);
        return;
      }

      const cleanText = (req.text ?? '').trim();
      if (!cleanText) return;

      if (req.mode === 'with-source' && req.sourceLink) {
        insertNodesAtTarget(
          {
            type: 'sourceQuote',
            attrs: {
              ...req.sourceLink,
              quoteText: cleanText,
            },
          },
          req.target,
        );
        onNotify(t.editor.citationInserted);
        return;
      }

      if (req.mode === 'quote') {
        const paragraphs: JSONContent[] = cleanText.split(/\n{2,}/).map((p) => ({
          type: 'paragraph',
          content: [{ type: 'text', text: p }],
        }));
        insertNodesAtTarget({ type: 'blockquote', content: paragraphs }, req.target);
        return;
      }

      if (req.mode === 'footnote') {
        const citationSuffix = req.sourceLink?.citationLabel ? ` ${req.sourceLink.citationLabel}` : '';
        insertNodesAtTarget(
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: '[*] ', marks: [{ type: 'superscript' }, { type: 'bold' }] },
              { type: 'text', text: `${cleanText}${citationSuffix}`, marks: [{ type: 'italic' }] },
            ],
          },
          req.target,
        );
        return;
      }

      // Plain transfer — preserves paragraph breaks cleanly without wiping existing prose
      const paragraphs: JSONContent[] = cleanText.split(/\n{2,}/).map((p) => ({
        type: 'paragraph',
        content: [{ type: 'text', text: p }],
      }));
      insertNodesAtTarget(paragraphs, req.target);
    };

    const insertToc = () => {
      if (!editor) return;
      const headings = getHeadings();
      if (headings.length === 0) {
        onNotify(t.selectionMenu.noHeadingFound);
        return;
      }
      const nodes: JSONContent[] = [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: t.editor.tocTitle }] },
        {
          type: 'bulletList',
          content: headings.map((h) => ({
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: `${'  '.repeat(Math.max(0, h.level - 1))}${h.text}` }],
              },
            ],
          })),
        },
      ];
      editor.chain().focus().insertContentAt(0, nodes).run();
    };

    const insertBibliography = (srcList: SourceMetadata[], style: CitationStyle) => {
      if (!editor) return;
      if (srcList.length === 0) {
        onNotify(t.sidebar.noSources);
        return;
      }
      const sorted = sortSourcesAlphabetically(srcList);
      const nodes: JSONContent[] = [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: t.editor.bibliographyTitle }] },
        ...sorted.map((s, idx) => ({
          type: 'paragraph',
          content: [{ type: 'text', text: formatBibliographyEntry(s, style, idx + 1) }],
        })),
      ];
      const endPos = editor.state.doc.content.size;
      editor.chain().insertContentAt(endPos, nodes).run();
    };

    const insertFootnote = (noteText: string) => {
      if (!editor || !noteText.trim()) return;
      const endPos = editor.state.doc.content.size;
      editor
        .chain()
        .focus()
        .insertContent([{ type: 'text', text: '[†]', marks: [{ type: 'superscript' }, { type: 'bold' }] }])
        .insertContentAt(endPos + 3, {
          type: 'paragraph',
          content: [
            { type: 'text', text: '† ', marks: [{ type: 'bold' }] },
            { type: 'text', text: noteText.trim(), marks: [{ type: 'italic' }] },
          ],
        })
        .run();
    };

    useImperativeHandle(ref, () => ({
      applyTransfer,
      getHeadings,
      getJson: () => editor?.getJSON() ?? activeDoc.content,
      getHtml: () => editor?.getHTML() ?? '',
      setHtmlContent: (html: string, targetDocId?: string) => {
        if (targetDocId) {
          activeDocIdRef.current = targetDocId;
        }
        editor?.commands.setContent(html, { emitUpdate: true });
      },
      insertTable: () => {
        editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      },
      insertImageDataUrl: (dataUrl: string, alt?: string) => {
        editor?.chain().focus().setImage({ src: dataUrl, alt: alt ?? 'Image' }).run();
      },
      insertFootnote,
      insertToc,
      insertBibliography,
      insertPageBreak: () => {
        editor?.chain().focus().insertContent({ type: 'pageBreak' }).run();
      },
      undo: () => {
        editor?.chain().focus().undo().run();
      },
      redo: () => {
        editor?.chain().focus().redo().run();
      },
      openFindReplace: () => setShowFindBar(true),
    }));

    const handleReplaceAll = () => {
      if (!editor || !findQuery) return;
      const json = editor.getJSON();
      let replacements = 0;
      const replaceNode = (node: JSONContent): JSONContent => {
        if (node.type === 'text' && typeof node.text === 'string') {
          const parts = node.text.split(findQuery);
          if (parts.length > 1) {
            replacements += parts.length - 1;
            return { ...node, text: parts.join(replaceQuery) };
          }
          return node;
        }
        if (node.content) {
          return { ...node, content: node.content.map(replaceNode) };
        }
        return node;
      };
      const updated = replaceNode(json);
      if (replacements > 0) {
        editor.commands.setContent(updated, { emitUpdate: true });
        onNotify(`${replacements} × "${findQuery}" → "${replaceQuery}"`);
      } else {
        onNotify(t.sidebar.noSearchResults);
      }
    };

    const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
      if (isSvg) {
        void file.text().then((rawSvg) => {
          const cleanSvg = sanitizeSvgToString(rawSvg);
          const encoded = btoa(unescape(encodeURIComponent(cleanSvg)));
          editor?.chain().focus().setImage({ src: `data:image/svg+xml;base64,${encoded}`, alt: file.name }).run();
        });
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          editor?.chain().focus().setImage({ src: reader.result, alt: file.name }).run();
        }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    };

    const pageSetup = activeDoc.pageSetup ?? DEFAULT_PAGE_SETUP;
    const paperMaxWidth =
      pageSetup.size === 'A5'
        ? pageSetup.orientation === 'landscape'
          ? 794
          : 559
        : pageSetup.size === 'Letter'
          ? pageSetup.orientation === 'landscape'
            ? 1056
            : 816
          : pageSetup.orientation === 'landscape'
            ? 1122
            : 794;

    return (
      <section
        className={`right-editor-pane ${isFocusMode ? 'focus-fullscreen' : ''}`}
        style={!isFocusMode && widthPx ? { width: `${widthPx}px` } : undefined}
        aria-label={t.editor.untitledDoc}
      >
        {/* Editor Document Header */}
        <div className="editor-header">
          <FileText size={15} aria-hidden="true" />
          <input
            type="text"
            className="editor-title-input"
            aria-label={t.editor.untitledDoc}
            value={activeDoc.title}
            onChange={(e) => onRenameDoc(activeDoc.id, e.target.value)}
          />
          {documents.length > 1 && (
            <select
              aria-label={t.editor.switchDoc}
              value={activeDoc.id}
              onChange={(e) => onSelectDoc(e.target.value)}
              style={{ maxInlineSize: '150px', padding: '3px 6px' }}
            >
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="btn-icon"
            title={t.editor.newDoc}
            aria-label={t.editor.newDoc}
            onClick={() => onCreateDoc()}
          >
            <FilePlus2 size={15} aria-hidden="true" />
          </button>
          {documents.length > 1 && (
            <button
              type="button"
              className="btn-icon"
              title={t.common.delete}
              aria-label={t.common.delete}
              onClick={() => onDeleteDoc(activeDoc)}
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="btn-icon"
            title={viewMode === 'paginated' ? t.menu.modeContinuousEditor : t.menu.modePaginated}
            aria-label={t.menu.modePaginated}
            aria-pressed={viewMode === 'paginated'}
            onClick={onToggleViewMode}
          >
            <Columns2 size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={isFocusMode ? t.menu.modeSplit : t.menu.modeFocusEditor}
            aria-label={t.menu.modeFocusEditor}
            aria-pressed={isFocusMode}
            onClick={onToggleFocusMode}
          >
            {isFocusMode ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
          </button>
        </div>

        {/* Rich Word-Like Formatting Ribbon */}
        <div className="editor-ribbon" role="toolbar" aria-label={t.editor.untitledDoc}>
          <button
            type="button"
            className="btn-icon"
            title={t.menu.undo}
            aria-label={t.menu.undo}
            onClick={() => editor?.chain().focus().undo().run()}
          >
            <Undo2 size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.menu.redo}
            aria-label={t.menu.redo}
            onClick={() => editor?.chain().focus().redo().run()}
          >
            <Redo2 size={14} aria-hidden="true" />
          </button>
          <span className="ribbon-divider" aria-hidden="true" />

          <select
            aria-label={t.editor.fontFamily}
            onChange={(e) => {
              if (e.target.value) editor?.chain().focus().setFontFamily(e.target.value).run();
              else editor?.chain().focus().unsetFontFamily().run();
            }}
            defaultValue=""
            style={{ maxInlineSize: '110px', padding: '2px 4px', fontSize: '12px' }}
          >
            <option value="">{t.editor.fontFamily}</option>
            {FONT_FAMILIES.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          <select
            aria-label={t.editor.fontSize}
            onChange={(e) => {
              if (e.target.value) editor?.chain().focus().setFontSize(e.target.value).run();
              else editor?.chain().focus().unsetFontSize().run();
            }}
            defaultValue=""
            style={{ maxInlineSize: '68px', padding: '2px 4px', fontSize: '12px' }}
          >
            <option value="">{t.editor.fontSize}</option>
            {FONT_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <span className="ribbon-divider" aria-hidden="true" />

          <button
            type="button"
            className="btn-icon"
            title="H1"
            aria-label="Heading 1"
            aria-pressed={editor?.isActive('heading', { level: 1 })}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
          >
            <Heading1 size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title="H2"
            aria-label="Heading 2"
            aria-pressed={editor?.isActive('heading', { level: 2 })}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            <Heading2 size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title="H3"
            aria-label="Heading 3"
            aria-pressed={editor?.isActive('heading', { level: 3 })}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            <Heading3 size={14} aria-hidden="true" />
          </button>

          <span className="ribbon-divider" aria-hidden="true" />

          <button
            type="button"
            className="btn-icon"
            title={t.editor.bold}
            aria-label={t.editor.bold}
            aria-pressed={editor?.isActive('bold')}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            <Bold size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.italic}
            aria-label={t.editor.italic}
            aria-pressed={editor?.isActive('italic')}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            <Italic size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.underline}
            aria-label={t.editor.underline}
            aria-pressed={editor?.isActive('underline')}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
          >
            <UnderlineIcon size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.strike}
            aria-label={t.editor.strike}
            aria-pressed={editor?.isActive('strike')}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
          >
            <Strikethrough size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.subscript}
            aria-label={t.editor.subscript}
            aria-pressed={editor?.isActive('subscript')}
            onClick={() => editor?.chain().focus().toggleSubscript().run()}
          >
            <SubIcon size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.superscript}
            aria-label={t.editor.superscript}
            aria-pressed={editor?.isActive('superscript')}
            onClick={() => editor?.chain().focus().toggleSuperscript().run()}
          >
            <SupIcon size={14} aria-hidden="true" />
          </button>

          <input
            type="color"
            aria-label={t.editor.textColor}
            title={t.editor.textColor}
            defaultValue="#1d4ed8"
            onChange={(e) => editor?.chain().focus().setColor(e.target.value).run()}
            style={{ width: '24px', height: '24px', padding: '1px', cursor: 'pointer' }}
          />
          <button
            type="button"
            className="btn-icon"
            title={t.editor.highlightColor}
            aria-label={t.editor.highlightColor}
            aria-pressed={editor?.isActive('highlight')}
            onClick={() => editor?.chain().focus().toggleHighlight({ color: '#fef08a' }).run()}
          >
            <Highlighter size={14} aria-hidden="true" />
          </button>

          <span className="ribbon-divider" aria-hidden="true" />

          <button
            type="button"
            className="btn-icon"
            title={t.editor.alignLeft}
            aria-label={t.editor.alignLeft}
            onClick={() => editor?.chain().focus().setTextAlign('left').run()}
          >
            <AlignLeft size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.alignCenter}
            aria-label={t.editor.alignCenter}
            onClick={() => editor?.chain().focus().setTextAlign('center').run()}
          >
            <AlignCenter size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.alignRight}
            aria-label={t.editor.alignRight}
            onClick={() => editor?.chain().focus().setTextAlign('right').run()}
          >
            <AlignRight size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.alignJustify}
            aria-label={t.editor.alignJustify}
            onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
          >
            <AlignJustify size={14} aria-hidden="true" />
          </button>

          <span className="ribbon-divider" aria-hidden="true" />

          <button
            type="button"
            className="btn-icon"
            title={t.editor.bulletList}
            aria-label={t.editor.bulletList}
            aria-pressed={editor?.isActive('bulletList')}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            <List size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.orderedList}
            aria-label={t.editor.orderedList}
            aria-pressed={editor?.isActive('orderedList')}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.blockquote}
            aria-label={t.editor.blockquote}
            aria-pressed={editor?.isActive('blockquote')}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          >
            <Quote size={14} aria-hidden="true" />
          </button>

          <span className="ribbon-divider" aria-hidden="true" />

          <button
            type="button"
            className="btn-icon"
            title={t.menu.insertTable}
            aria-label={t.menu.insertTable}
            onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          >
            <TableIcon size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.menu.insertImage}
            aria-label={t.menu.insertImage}
            onClick={() => imageInputRef.current?.click()}
          >
            <ImagePlus size={14} aria-hidden="true" />
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={handleImageFileSelected}
          />
          <button
            type="button"
            className="btn-icon"
            title={t.menu.insertFootnote}
            aria-label={t.menu.insertFootnote}
            onClick={() => setShowFootnoteInput((v) => !v)}
          >
            <span style={{ fontWeight: 700, fontSize: '11px' }}>fn</span>
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.menu.insertToc}
            aria-label={t.menu.insertToc}
            onClick={insertToc}
          >
            <ListTree size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.menu.insertBibliography}
            aria-label={t.menu.insertBibliography}
            onClick={() => insertBibliography(sources, citationStyle)}
          >
            <BookMarked size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.menu.insertPageBreak}
            aria-label={t.menu.insertPageBreak}
            onClick={() => editor?.chain().focus().insertContent({ type: 'pageBreak' }).run()}
          >
            <SeparatorHorizontal size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.clearFormatting}
            aria-label={t.editor.clearFormatting}
            onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
          >
            <Eraser size={14} aria-hidden="true" />
          </button>

          <span className="ribbon-divider" aria-hidden="true" />

          <button
            type="button"
            className="btn-icon"
            title={t.menu.findReplaceEditor}
            aria-label={t.menu.findReplaceEditor}
            aria-pressed={showFindBar}
            onClick={() => setShowFindBar((v) => !v)}
          >
            <Search size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.editor.pageSetup}
            aria-label={t.editor.pageSetup}
            aria-pressed={showPageSetup}
            onClick={() => setShowPageSetup((v) => !v)}
          >
            <Settings2 size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title={t.common.print}
            aria-label={t.common.print}
            onClick={() => window.print()}
          >
            <Printer size={14} aria-hidden="true" />
          </button>

          <span style={{ marginInlineStart: 'auto', fontSize: '11px', color: 'var(--text-muted)' }}>
            {saveStatus === 'saving'
              ? t.editor.saving
              : saveStatus === 'dirty'
                ? t.editor.unsavedChanges
                : t.editor.saved}
          </span>
        </div>

        {/* Inline Footnote Bar */}
        {showFootnoteInput && (
          <div className="viewer-toolbar">
            <input
              type="text"
              style={{ flex: 1, padding: '4px 8px' }}
              placeholder={t.editor.footnotePrompt}
              value={footnoteDraft}
              onChange={(e) => setFootnoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && footnoteDraft.trim()) {
                  insertFootnote(footnoteDraft);
                  setFootnoteDraft('');
                  setShowFootnoteInput(false);
                }
              }}
            />
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                if (footnoteDraft.trim()) {
                  insertFootnote(footnoteDraft);
                  setFootnoteDraft('');
                  setShowFootnoteInput(false);
                }
              }}
            >
              {t.common.add}
            </button>
            <button type="button" className="btn-pill" onClick={() => setShowFootnoteInput(false)}>
              {t.common.close}
            </button>
          </div>
        )}

        {/* Inline Find & Replace Bar */}
        {showFindBar && (
          <div className="viewer-toolbar">
            <input
              type="search"
              placeholder={t.editor.findPlaceholder}
              aria-label={t.editor.findPlaceholder}
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              style={{ flex: 1, padding: '4px 8px' }}
            />
            <input
              type="text"
              placeholder={t.editor.replacePlaceholder}
              aria-label={t.editor.replacePlaceholder}
              value={replaceQuery}
              onChange={(e) => setReplaceQuery(e.target.value)}
              style={{ flex: 1, padding: '4px 8px' }}
            />
            <button type="button" className="btn-primary" onClick={handleReplaceAll}>
              {t.common.replaceAll}
            </button>
            <button type="button" className="btn-pill" onClick={() => setShowFindBar(false)}>
              {t.common.close}
            </button>
          </div>
        )}

        {/* Inline Page Setup Bar */}
        {showPageSetup && (
          <div className="viewer-toolbar" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
              {t.editor.pageSize}:
              <select
                value={pageSetup.size}
                onChange={(e) =>
                  onPageSetupChange(activeDoc.id, {
                    ...pageSetup,
                    size: e.target.value as PageSetupConfig['size'],
                  })
                }
              >
                <option value="A4">A4</option>
                <option value="A5">A5</option>
                <option value="Letter">Letter</option>
              </select>
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
              {t.editor.orientation}:
              <select
                value={pageSetup.orientation}
                onChange={(e) =>
                  onPageSetupChange(activeDoc.id, {
                    ...pageSetup,
                    orientation: e.target.value as PageSetupConfig['orientation'],
                  })
                }
              >
                <option value="portrait">{t.editor.portrait}</option>
                <option value="landscape">{t.editor.landscape}</option>
              </select>
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
              {t.editor.lineSpacing}:
              <select
                value={String(pageSetup.lineSpacing)}
                onChange={(e) =>
                  onPageSetupChange(activeDoc.id, {
                    ...pageSetup,
                    lineSpacing: Number(e.target.value),
                  })
                }
              >
                <option value="1.15">1.15</option>
                <option value="1.5">1.5</option>
                <option value="2">2.0</option>
              </select>
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
              {t.editor.marginsMm}:
              <input
                type="number"
                min={10}
                max={50}
                value={pageSetup.marginLeftMm}
                onChange={(e) => {
                  const mm = Math.max(10, Math.min(50, Number(e.target.value) || 25));
                  onPageSetupChange(activeDoc.id, {
                    ...pageSetup,
                    marginTopMm: mm,
                    marginBottomMm: mm,
                    marginLeftMm: mm,
                    marginRightMm: mm,
                  });
                }}
                style={{ width: '54px', padding: '2px 6px' }}
              />
            </label>
            <button type="button" className="btn-pill" onClick={() => setShowPageSetup(false)}>
              {t.common.close}
            </button>
          </div>
        )}

        {/* Active Table Row/Col Controls */}
        {editor?.isActive('table') && (
          <div className="viewer-toolbar" style={{ fontSize: '11.5px' }}>
            <button type="button" className="btn-pill" onClick={() => editor.chain().focus().addRowAfter().run()}>
              + Row
            </button>
            <button type="button" className="btn-pill" onClick={() => editor.chain().focus().deleteRow().run()}>
              − Row
            </button>
            <button type="button" className="btn-pill" onClick={() => editor.chain().focus().addColumnAfter().run()}>
              + Col
            </button>
            <button type="button" className="btn-pill" onClick={() => editor.chain().focus().deleteColumn().run()}>
              − Col
            </button>
            <button type="button" className="btn-pill" onClick={() => editor.chain().focus().deleteTable().run()}>
              {t.common.delete} Table
            </button>
          </div>
        )}

        {/* Authoring Surface */}
        <div
          className={`editor-stage ${viewMode === 'continuous' ? 'continuous' : ''}`}
          style={{ ['--editor-line-spacing' as string]: String(pageSetup.lineSpacing || 1.5) }}
        >
          <div
            className="editor-paper"
            style={
              viewMode === 'paginated'
                ? {
                    maxInlineSize: `${paperMaxWidth}px`,
                    padding: `${Math.round(pageSetup.marginTopMm * 1.4)}px ${Math.round(
                      pageSetup.marginLeftMm * 1.6,
                    )}px`,
                  }
                : undefined
            }
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </section>
    );
  },
);

WordEditorPane.displayName = 'WordEditorPane';
