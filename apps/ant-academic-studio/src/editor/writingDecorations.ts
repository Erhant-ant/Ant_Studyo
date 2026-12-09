import { Extension } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type {
  WritingCategory,
  WritingSuggestion,
} from "../features/writing-assistant/deterministicRules";
import { buildPlainTextOffsetMap, mapPlainRangeToPm } from "./aiSignalDecorations";

export interface WritingHighlightConfig {
  suggestions: WritingSuggestion[];
  enabled: boolean;
  activeSuggestionId: string | null;
}

export const WRITING_SUGGESTION_PLUGIN_KEY = new PluginKey<DecorationSet>(
  "antWritingSuggestionDecorations",
);

function resolveWritingSpanClass(category: WritingCategory, isActive: boolean): string {
  const base =
    category === "spelling_mechanics"
      ? "writing-span-spelling"
      : category === "academic_style"
        ? "writing-span-style"
        : category === "readability"
          ? "writing-span-readability"
          : "writing-span-llm";
  return isActive ? `${base} writing-span-active` : base;
}

export function buildWritingDecorationSet(
  doc: PmNode,
  config: WritingHighlightConfig,
): DecorationSet {
  if (!config.enabled || config.suggestions.length === 0) {
    return DecorationSet.empty;
  }

  const chunks = buildPlainTextOffsetMap(doc);
  if (chunks.length === 0) return DecorationSet.empty;

  const decorations: Decoration[] = [];
  for (const item of config.suggestions) {
    const pmRange = mapPlainRangeToPm(chunks, item.startChar, item.endChar);
    if (!pmRange) continue;

    // Verify the exact verbatim text still matches before decorating so stale spans never misalign
    const sliceText = doc.textBetween(pmRange.from, pmRange.to, "\n\n");
    if (sliceText !== item.originalText) continue;

    const isActive = config.activeSuggestionId === item.id;
    const className = resolveWritingSpanClass(item.category, isActive);
    const title = item.suggestedText
      ? `${item.title}: "${item.originalText}" → "${item.suggestedText}"`
      : `${item.title}: ${item.explanation}`;

    decorations.push(
      Decoration.inline(pmRange.from, pmRange.to, {
        class: className,
        title,
        "data-writing-suggestion-id": item.id,
        "data-writing-category": item.category,
      }),
    );
  }

  return DecorationSet.create(doc, decorations);
}

/**
 * Pure visual ProseMirror DecorationSet extension for Phase 7 Grammarly-style
 * suggestion underlines. Never mutates document content, HTML export, or undo stack.
 */
export const WritingSuggestionHighlightExtension = Extension.create({
  name: "antWritingSuggestionHighlight",

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: WRITING_SUGGESTION_PLUGIN_KEY,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, prevSet) {
            const nextConfig = tr.getMeta(WRITING_SUGGESTION_PLUGIN_KEY) as
              | WritingHighlightConfig
              | undefined;
            if (nextConfig) {
              return buildWritingDecorationSet(tr.doc, nextConfig);
            }
            if (tr.docChanged) {
              return prevSet.map(tr.mapping, tr.doc);
            }
            return prevSet;
          },
        },
        props: {
          decorations(state) {
            return WRITING_SUGGESTION_PLUGIN_KEY.getState(state) ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});
