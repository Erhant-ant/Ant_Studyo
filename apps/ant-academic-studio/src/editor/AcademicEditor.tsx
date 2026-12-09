import Placeholder from "@tiptap/extension-placeholder";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { closeHistory } from "@tiptap/pm/history";
import { DOMParser as PmDOMParser } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  ChevronDown,
  ChevronUp,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Replace,
  Search,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from "lucide-react";
import {
  type Ref,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { computeTextMetrics } from "../core/textMetrics";
import { Button, Tooltip } from "../design-system";
import type { TranslationCatalog } from "../i18n/types";
import {
  type ActiveSignalFocus,
  AI_SIGNAL_PLUGIN_KEY,
  type AiHighlightConfig,
  AiSignalHighlightExtension,
  buildPlainTextOffsetMap,
  mapPlainRangeToPm,
} from "./aiSignalDecorations";
import { findMatchesInDoc, type MatchRange } from "./findReplace";
import {
  WRITING_SUGGESTION_PLUGIN_KEY,
  type WritingHighlightConfig,
  WritingSuggestionHighlightExtension,
} from "./writingDecorations";

export interface EditorSelectionInfo {
  text: string;
  words: number;
  from: number;
  to: number;
}

export interface ScrollToSignalRequest {
  segmentIndex: number;
  sentenceIndex?: number | null;
  nonce: number;
}

export interface AcademicEditorHandle {
  focusPlainRange: (startChar: number, endChar: number) => boolean;
  replacePlainRange: (
    startChar: number,
    endChar: number,
    expectedOriginal: string,
    replacement: string,
  ) => boolean;
  replacePmRange: (
    from: number,
    to: number,
    expectedOriginal: string,
    replacement: string,
  ) => boolean;
  insertTextAtCursor: (text: string) => boolean;
  appendBibliographyEntry: (entryText: string, headingIfMissing: string | null) => boolean;
  undo: () => boolean;
}

export interface AcademicEditorProps {
  editorRef?: Ref<AcademicEditorHandle>;
  documentKey: string;
  initialHtml: string;
  fontClassName: string;
  placeholder: string;
  findBarOpen: boolean;
  onFindBarOpenChange: (open: boolean) => void;
  onContentChange: (payload: { html: string; text: string }) => void;
  onSelectionChange: (selection: EditorSelectionInfo) => void;
  aiHighlightConfig?: AiHighlightConfig | null;
  writingHighlightConfig?: WritingHighlightConfig | null;
  scrollToSignalRequest?: ScrollToSignalRequest | null;
  onSignalClick?: (focus: ActiveSignalFocus) => void;
  onWritingSuggestionClick?: (suggestionId: string) => void;
  t: TranslationCatalog;
}

export function AcademicEditor({
  editorRef,
  documentKey,
  initialHtml,
  fontClassName,
  placeholder,
  findBarOpen,
  onFindBarOpenChange,
  onContentChange,
  onSelectionChange,
  aiHighlightConfig = null,
  writingHighlightConfig = null,
  scrollToSignalRequest = null,
  onSignalClick,
  onWritingSuggestionClick,
  t,
}: AcademicEditorProps) {
  const [findQuery, setFindQuery] = useState("");
  const [replaceValue, setReplaceValue] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [, setToolbarTick] = useState(0);

  const hydratedKeyRef = useRef<string>(documentKey);
  const findInputRef = useRef<HTMLInputElement>(null);
  const findInputId = useId();
  const replaceInputId = useId();

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: false,
      }),
      Subscript,
      Superscript,
      Placeholder.configure({
        placeholder,
      }),
      AiSignalHighlightExtension,
      WritingSuggestionHighlightExtension,
    ],
    content: initialHtml || "<p></p>",
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": t.workspace.contentLabel,
        class: `tiptap-academic-editor ${fontClassName}`,
      },
    },
    onUpdate: ({ editor: instance }) => {
      onContentChange({
        html: instance.getHTML(),
        text: instance.getText({ blockSeparator: "\n\n" }),
      });
      setToolbarTick((n) => n + 1);
    },
    onSelectionUpdate: ({ editor: instance }) => {
      const { from, to } = instance.state.selection;
      const selected = to > from ? instance.state.doc.textBetween(from, to, " ", "\n").trim() : "";
      onSelectionChange({
        text: selected,
        words: selected ? computeTextMetrics(selected).words : 0,
        from,
        to,
      });
      setToolbarTick((n) => n + 1);
    },
  });

  // Update ProseMirror typography class dynamically when font profile changes
  useEffect(() => {
    if (!editor) return;
    editor.setOptions({
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-multiline": "true",
          "aria-label": t.workspace.contentLabel,
          class: `tiptap-academic-editor ${fontClassName}`,
        },
      },
    });
  }, [editor, fontClassName, t.workspace.contentLabel]);

  // Hydrate content cleanly with a fresh ProseMirror undo stack when switching tabs or restoring a version
  useEffect(() => {
    if (!editor) return;
    if (hydratedKeyRef.current !== documentKey) {
      hydratedKeyRef.current = documentKey;
      const parsedBody = new window.DOMParser().parseFromString(
        initialHtml || "<p></p>",
        "text/html",
      ).body;
      const doc = PmDOMParser.fromSchema(editor.schema).parse(parsedBody);
      const freshState = EditorState.create({
        doc,
        plugins: editor.state.plugins,
      });
      editor.view.updateState(freshState);
      if (aiHighlightConfig) {
        editor.view.dispatch(editor.state.tr.setMeta(AI_SIGNAL_PLUGIN_KEY, aiHighlightConfig));
      }
      if (writingHighlightConfig) {
        editor.view.dispatch(
          editor.state.tr.setMeta(WRITING_SUGGESTION_PLUGIN_KEY, writingHighlightConfig),
        );
      }
      onSelectionChange({ text: "", words: 0, from: 0, to: 0 });
      setToolbarTick((n) => n + 1);
    }
  }, [
    aiHighlightConfig,
    documentKey,
    editor,
    initialHtml,
    onSelectionChange,
    writingHighlightConfig,
  ]);

  useEffect(() => {
    if (findBarOpen) {
      window.setTimeout(() => findInputRef.current?.focus(), 0);
    }
  }, [findBarOpen]);

  // Update pure visual AI signal ProseMirror decorations without mutating doc/history
  useEffect(() => {
    if (!editor || !aiHighlightConfig) return;
    const tr = editor.state.tr.setMeta(AI_SIGNAL_PLUGIN_KEY, aiHighlightConfig);
    editor.view.dispatch(tr);
  }, [aiHighlightConfig, editor]);

  // Update pure visual writing suggestion underlines without mutating doc/history
  useEffect(() => {
    if (!editor || !writingHighlightConfig) return;
    const tr = editor.state.tr.setMeta(WRITING_SUGGESTION_PLUGIN_KEY, writingHighlightConfig);
    editor.view.dispatch(tr);
  }, [editor, writingHighlightConfig]);

  // Imperative safe edit & focus helpers (always verify verbatim text before replacing; preserves native Undo)
  useImperativeHandle(
    editorRef,
    () => ({
      focusPlainRange(startChar: number, endChar: number) {
        if (!editor) return false;
        const chunks = buildPlainTextOffsetMap(editor.state.doc);
        const pmRange = mapPlainRangeToPm(chunks, startChar, endChar);
        if (!pmRange) return false;
        editor.commands.setTextSelection({ from: pmRange.from, to: pmRange.to });
        editor.commands.scrollIntoView();
        return true;
      },
      replacePlainRange(
        startChar: number,
        endChar: number,
        expectedOriginal: string,
        replacement: string,
      ) {
        if (!editor) return false;
        const chunks = buildPlainTextOffsetMap(editor.state.doc);
        const pmRange = mapPlainRangeToPm(chunks, startChar, endChar);
        if (!pmRange) return false;
        const current = editor.state.doc.textBetween(pmRange.from, pmRange.to, "\n\n");
        if (current !== expectedOriginal) return false;
        editor.view.dispatch(closeHistory(editor.state.tr));
        return editor
          .chain()
          .focus()
          .insertContentAt({ from: pmRange.from, to: pmRange.to }, replacement)
          .run();
      },
      replacePmRange(from: number, to: number, expectedOriginal: string, replacement: string) {
        if (!editor || to <= from) return false;
        const maxPos = editor.state.doc.content.size;
        if (from < 0 || to > maxPos) return false;
        const current = editor.state.doc.textBetween(from, to, " ", "\n").trim();
        if (current !== expectedOriginal.trim()) return false;
        editor.view.dispatch(closeHistory(editor.state.tr));
        return editor.chain().focus().insertContentAt({ from, to }, replacement).run();
      },
      insertTextAtCursor(text: string) {
        if (!editor || !text) return false;
        editor.view.dispatch(closeHistory(editor.state.tr));
        return editor.chain().focus().insertContent(text).run();
      },
      appendBibliographyEntry(entryText: string, headingIfMissing: string | null) {
        if (!editor || !entryText.trim()) return false;
        editor.view.dispatch(closeHistory(editor.state.tr));
        const endPos = editor.state.doc.content.size;
        const nodes: Array<Record<string, unknown>> = [];
        if (headingIfMissing) {
          nodes.push({
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: headingIfMissing }],
          });
        }
        nodes.push({
          type: "paragraph",
          content: [{ type: "text", text: entryText.trim() }],
        });
        return editor.chain().focus().insertContentAt(endPos, nodes).run();
      },
      undo() {
        if (!editor?.can().undo()) return false;
        return editor.chain().focus().undo().run();
      },
    }),
    [editor],
  );

  // Reveal and select a segment/sentence when clicked in the right AI Detector panel
  useEffect(() => {
    if (!editor || !scrollToSignalRequest || !aiHighlightConfig?.result) return;
    const seg = aiHighlightConfig.result.segments.find(
      (s) => s.index === scrollToSignalRequest.segmentIndex,
    );
    if (!seg) return;

    let startChar = seg.start_char;
    let endChar = seg.end_char;
    if (scrollToSignalRequest.sentenceIndex != null) {
      const sent = seg.sentences.find((s) => s.index === scrollToSignalRequest.sentenceIndex);
      if (sent) {
        startChar = sent.start_char;
        endChar = sent.end_char;
      }
    }

    const chunks = buildPlainTextOffsetMap(editor.state.doc);
    const pmRange = mapPlainRangeToPm(chunks, startChar, endChar);
    if (!pmRange) return;

    editor.commands.setTextSelection({ from: pmRange.from, to: pmRange.to });
    editor.commands.scrollIntoView();
  }, [aiHighlightConfig?.result, editor, scrollToSignalRequest]);

  const matches: MatchRange[] = useMemo(() => {
    if (!editor || !findBarOpen || !findQuery) return [];
    return findMatchesInDoc(editor.state.doc, findQuery, caseSensitive);
  }, [caseSensitive, editor, findBarOpen, findQuery]);

  useEffect(() => {
    if (activeMatchIndex >= matches.length) {
      setActiveMatchIndex(0);
    }
  }, [activeMatchIndex, matches.length]);

  const focusMatch = useCallback(
    (index: number) => {
      if (!editor || matches.length === 0) return;
      const safeIndex = ((index % matches.length) + matches.length) % matches.length;
      const target = matches[safeIndex];
      if (!target) return;
      setActiveMatchIndex(safeIndex);
      editor.chain().focus().setTextSelection({ from: target.from, to: target.to }).run();
    },
    [editor, matches],
  );

  const handleReplaceCurrent = () => {
    if (!editor || matches.length === 0) return;
    const target = matches[activeMatchIndex] ?? matches[0];
    if (!target) return;
    editor
      .chain()
      .focus()
      .insertContentAt({ from: target.from, to: target.to }, replaceValue)
      .run();
  };

  const handleReplaceAll = () => {
    if (!editor || matches.length === 0) return;
    const tr = editor.state.tr;
    // Apply from end to start so earlier document offsets stay exact
    for (let i = matches.length - 1; i >= 0; i -= 1) {
      const range = matches[i];
      if (!range) continue;
      tr.insertText(replaceValue, range.from, range.to);
    }
    editor.view.dispatch(tr);
    editor.commands.focus();
  };

  if (!editor) {
    return null;
  }

  return (
    <div className="flex flex-col">
      {/* Academic Formatting Toolbar */}
      <div
        role="toolbar"
        aria-label={t.editor.toolbarLabel}
        className="mb-3 flex flex-wrap items-center gap-1 border-b pb-2.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <Tooltip content={t.editor.undo} shortcut="Ctrl+Z">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.editor.undo}
            disabled={!editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Undo2 size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <Tooltip content={t.editor.redo} shortcut="Ctrl+Y">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.editor.redo}
            disabled={!editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Redo2 size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px"
          style={{ backgroundColor: "var(--border-subtle)" }}
        />

        <Tooltip content={t.editor.heading1}>
          <Button
            variant={editor.isActive("heading", { level: 1 }) ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.heading1}
            aria-pressed={editor.isActive("heading", { level: 1 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          >
            <Heading1 size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <Tooltip content={t.editor.heading2}>
          <Button
            variant={editor.isActive("heading", { level: 2 }) ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.heading2}
            aria-pressed={editor.isActive("heading", { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            <Heading2 size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <Tooltip content={t.editor.heading3}>
          <Button
            variant={editor.isActive("heading", { level: 3 }) ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.heading3}
            aria-pressed={editor.isActive("heading", { level: 3 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          >
            <Heading3 size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px"
          style={{ backgroundColor: "var(--border-subtle)" }}
        />

        <Tooltip content={t.editor.bold} shortcut="Ctrl+B">
          <Button
            variant={editor.isActive("bold") ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.bold}
            aria-pressed={editor.isActive("bold")}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <Tooltip content={t.editor.italic} shortcut="Ctrl+I">
          <Button
            variant={editor.isActive("italic") ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.italic}
            aria-pressed={editor.isActive("italic")}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <Tooltip content={t.editor.underline} shortcut="Ctrl+U">
          <Button
            variant={editor.isActive("underline") ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.underline}
            aria-pressed={editor.isActive("underline")}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <UnderlineIcon size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <Tooltip content={t.editor.superscript}>
          <Button
            variant={editor.isActive("superscript") ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.superscript}
            aria-pressed={editor.isActive("superscript")}
            onClick={() => editor.chain().focus().toggleSuperscript().run()}
          >
            <SuperscriptIcon size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <Tooltip content={t.editor.subscript}>
          <Button
            variant={editor.isActive("subscript") ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.subscript}
            aria-pressed={editor.isActive("subscript")}
            onClick={() => editor.chain().focus().toggleSubscript().run()}
          >
            <SubscriptIcon size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px"
          style={{ backgroundColor: "var(--border-subtle)" }}
        />

        <Tooltip content={t.editor.bulletList}>
          <Button
            variant={editor.isActive("bulletList") ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.bulletList}
            aria-pressed={editor.isActive("bulletList")}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <Tooltip content={t.editor.orderedList}>
          <Button
            variant={editor.isActive("orderedList") ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.orderedList}
            aria-pressed={editor.isActive("orderedList")}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <Tooltip content={t.editor.blockquote}>
          <Button
            variant={editor.isActive("blockquote") ? "primary" : "ghost"}
            size="icon"
            aria-label={t.editor.blockquote}
            aria-pressed={editor.isActive("blockquote")}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote size={14} aria-hidden="true" />
          </Button>
        </Tooltip>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px"
          style={{ backgroundColor: "var(--border-subtle)" }}
        />

        <Tooltip content={t.editor.findReplace} shortcut="Ctrl+F">
          <Button
            variant={findBarOpen ? "primary" : "ghost"}
            size="sm"
            aria-label={t.editor.findReplace}
            aria-pressed={findBarOpen}
            onClick={() => onFindBarOpenChange(!findBarOpen)}
          >
            <Search size={13} aria-hidden="true" />
            <span className="hidden sm:inline">{t.editor.findShort}</span>
          </Button>
        </Tooltip>
      </div>

      {/* Collapsible Find & Replace Bar */}
      {findBarOpen && (
        <div
          className="mb-3 flex flex-col gap-2 rounded-md border p-2.5 text-xs"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-strong)",
          }}
        >
          <div className="flex items-center gap-1.5">
            <label htmlFor={findInputId} className="visually-hidden">
              {t.editor.findLabel}
            </label>
            <input
              ref={findInputRef}
              id={findInputId}
              type="search"
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setActiveMatchIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  focusMatch(e.shiftKey ? activeMatchIndex - 1 : activeMatchIndex);
                } else if (e.key === "Escape") {
                  onFindBarOpenChange(false);
                }
              }}
              placeholder={t.editor.findPlaceholder}
              className="min-h-8 min-w-0 flex-1 rounded border px-2.5 text-xs"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />

            <span
              className="min-w-10 text-center text-[11px] tabular-nums"
              style={{ color: "var(--text-secondary)" }}
            >
              {matches.length > 0 ? `${activeMatchIndex + 1}/${matches.length}` : "0/0"}
            </span>

            <Button
              size="icon"
              variant="secondary"
              aria-label={t.editor.prevMatch}
              disabled={matches.length === 0}
              onClick={() => focusMatch(activeMatchIndex - 1)}
            >
              <ChevronUp size={14} aria-hidden="true" />
            </Button>

            <Button
              size="icon"
              variant="secondary"
              aria-label={t.editor.nextMatch}
              disabled={matches.length === 0}
              onClick={() => focusMatch(activeMatchIndex + 1)}
            >
              <ChevronDown size={14} aria-hidden="true" />
            </Button>

            <Button
              size="sm"
              variant={caseSensitive ? "primary" : "secondary"}
              aria-pressed={caseSensitive}
              onClick={() => setCaseSensitive((prev) => !prev)}
            >
              Aa
            </Button>

            <Button
              size="icon"
              variant="ghost"
              aria-label={t.closeLabel}
              onClick={() => onFindBarOpenChange(false)}
            >
              <X size={14} aria-hidden="true" />
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor={replaceInputId} className="visually-hidden">
              {t.editor.replaceLabel}
            </label>
            <input
              id={replaceInputId}
              type="text"
              value={replaceValue}
              onChange={(e) => setReplaceValue(e.target.value)}
              placeholder={t.editor.replacePlaceholder}
              className="min-h-8 min-w-0 flex-1 rounded border px-2.5 text-xs"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={matches.length === 0}
              onClick={handleReplaceCurrent}
            >
              <Replace size={12} aria-hidden="true" />
              {t.editor.replaceOne}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={matches.length === 0}
              onClick={handleReplaceAll}
            >
              {t.editor.replaceAll}
            </Button>
          </div>
        </div>
      )}

      {/* Tiptap ProseMirror Surface */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: delegates click on highlighted signal spans inside contenteditable */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: keyboard navigation is handled natively by ProseMirror */}
      <div
        onClick={(event) => {
          const target = event.target as HTMLElement | null;
          const writingSpan = target?.closest<HTMLElement>("[data-writing-suggestion-id]");
          if (writingSpan && onWritingSuggestionClick) {
            const id = writingSpan.dataset.writingSuggestionId;
            if (id) {
              onWritingSuggestionClick(id);
              return;
            }
          }
          if (!onSignalClick) return;
          const span = target?.closest<HTMLElement>("[data-segment-index]");
          if (!span) return;
          const segIdx = Number(span.dataset.segmentIndex);
          if (!Number.isInteger(segIdx)) return;
          const sentRaw = span.dataset.sentenceIndex;
          const sentIdx = sentRaw !== undefined ? Number(sentRaw) : null;
          onSignalClick({
            segmentIndex: segIdx,
            sentenceIndex: sentIdx !== null && Number.isInteger(sentIdx) ? sentIdx : null,
          });
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
