import { Extension } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { AiDetectionResult, DetectionLabel } from "../lib/ipc/schemas";

export type AiHighlightGranularity = "paragraph" | "sentence";
export type AiHighlightFilter = "all" | "ai" | "human" | "uncertain" | "disagreement";

export interface ActiveSignalFocus {
  segmentIndex: number;
  sentenceIndex?: number | null;
}

export interface AiHighlightConfig {
  result: AiDetectionResult | null;
  enabled: boolean;
  granularity: AiHighlightGranularity;
  filter: AiHighlightFilter;
  activeFocus: ActiveSignalFocus | null;
  labelNames: Record<DetectionLabel, string>;
}

export const AI_SIGNAL_PLUGIN_KEY = new PluginKey<DecorationSet>("antAiSignalDecorations");

interface OffsetChunk {
  plainStart: number;
  plainEnd: number;
  pmStart: number;
  pmEnd: number;
}

/**
 * Builds an exact mapping between `editor.getText({ blockSeparator: "\n\n" })` character offsets
 * and ProseMirror document positions, preserving accuracy across headings, bold/italic marks,
 * superscripts, lists, and blockquotes without mutating the document model.
 */
export function buildPlainTextOffsetMap(doc: PmNode): OffsetChunk[] {
  const chunks: OffsetChunk[] = [];
  let plainOffset = 0;
  let seenBlock = false;

  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      if (seenBlock) {
        plainOffset += 2; // matches blockSeparator: "\n\n"
      }
      seenBlock = true;
      node.descendants((child, childRelPos) => {
        if (child.isText && child.text) {
          const pmStart = pos + 1 + childRelPos;
          const len = child.text.length;
          chunks.push({
            plainStart: plainOffset,
            plainEnd: plainOffset + len,
            pmStart,
            pmEnd: pmStart + len,
          });
          plainOffset += len;
        } else if (child.type.name === "hardBreak") {
          plainOffset += 1;
        }
        return true;
      });
      return false;
    }
    return true;
  });

  return chunks;
}

export function mapPlainRangeToPm(
  chunks: OffsetChunk[],
  startChar: number,
  endChar: number,
): { from: number; to: number } | null {
  if (endChar <= startChar || chunks.length === 0) return null;
  let from: number | null = null;
  let to: number | null = null;

  for (const chunk of chunks) {
    if (chunk.plainEnd <= startChar) continue;
    if (chunk.plainStart >= endChar) break;

    const overlapStart = Math.max(startChar, chunk.plainStart);
    const overlapEnd = Math.min(endChar, chunk.plainEnd);
    const pmFrom = chunk.pmStart + (overlapStart - chunk.plainStart);
    const pmTo = chunk.pmStart + (overlapEnd - chunk.plainStart);

    if (from === null) from = pmFrom;
    to = pmTo;
  }

  if (from === null || to === null || to <= from) return null;
  return { from, to };
}

export function mapPmPosToPlainOffset(doc: PmNode, pmPos: number): number | null {
  const chunks = buildPlainTextOffsetMap(doc);
  for (const chunk of chunks) {
    if (pmPos >= chunk.pmStart && pmPos <= chunk.pmEnd) {
      return chunk.plainStart + (pmPos - chunk.pmStart);
    }
  }
  return null;
}

/**
 * Computes visual intensity tier (1..4) strictly from verified signal strength [0, 1].
 */
export function computeIntensityTier(signalStrength: number): 1 | 2 | 3 | 4 {
  if (signalStrength >= 0.8) return 4;
  if (signalStrength >= 0.55) return 3;
  if (signalStrength >= 0.3) return 2;
  return 1;
}

export function matchesSignalFilter(
  label: DetectionLabel,
  disagreement: boolean,
  filter: AiHighlightFilter,
): boolean {
  if (label === "excluded" || label === "insufficient_text") return false;
  if (filter === "all") return true;
  if (filter === "ai") return label === "ai";
  if (filter === "human") return label === "human";
  if (filter === "uncertain") return label === "uncertain" || label === "mixed";
  if (filter === "disagreement") return disagreement;
  return true;
}

function resolveSpanClass(
  label: DetectionLabel,
  signalStrength: number,
  isActive: boolean,
): string | null {
  const tier = computeIntensityTier(signalStrength);
  let base: string | null = null;
  if (label === "human") {
    base = `signal-span-human signal-span-human-${tier}`;
  } else if (label === "ai") {
    base = `signal-span-ai signal-span-ai-${tier}`;
  } else if (label === "mixed") {
    base = "signal-span-mixed";
  } else if (label === "uncertain") {
    base = "signal-span-uncertain";
  }
  if (!base) return null;
  return isActive ? `${base} signal-span-active` : base;
}

export function buildSignalDecorationSet(doc: PmNode, config: AiHighlightConfig): DecorationSet {
  if (!config.enabled || !config.result) {
    return DecorationSet.empty;
  }

  const chunks = buildPlainTextOffsetMap(doc);
  if (chunks.length === 0) return DecorationSet.empty;

  const decorations: Decoration[] = [];

  for (const seg of config.result.segments) {
    if (seg.excluded || seg.label === "insufficient_text") continue;

    if (config.granularity === "sentence" && seg.sentences.length > 0) {
      for (const sent of seg.sentences) {
        if (!matchesSignalFilter(sent.label, sent.disagreement, config.filter)) continue;
        const pmRange = mapPlainRangeToPm(chunks, sent.start_char, sent.end_char);
        if (!pmRange) continue;

        const isActive =
          config.activeFocus?.segmentIndex === seg.index &&
          config.activeFocus?.sentenceIndex === sent.index;
        const className = resolveSpanClass(sent.label, sent.signal_strength, isActive);
        if (!className) continue;

        const labelText = config.labelNames[sent.label] ?? sent.label;
        const tooltip = `${labelText}${sent.disagreement ? " • Model disagreement" : ""} (sentence-level: lower reliability)`;

        decorations.push(
          Decoration.inline(pmRange.from, pmRange.to, {
            class: className,
            title: tooltip,
            "data-signal-label": sent.label,
            "data-segment-index": String(seg.index),
            "data-sentence-index": String(sent.index),
          }),
        );
      }
    } else {
      if (!matchesSignalFilter(seg.label, seg.disagreement, config.filter)) continue;
      const pmRange = mapPlainRangeToPm(chunks, seg.start_char, seg.end_char);
      if (!pmRange) continue;

      const isActive =
        config.activeFocus?.segmentIndex === seg.index && config.activeFocus?.sentenceIndex == null;
      const className = resolveSpanClass(seg.label, seg.signal_strength, isActive);
      if (!className) continue;

      const labelText = config.labelNames[seg.label] ?? seg.label;
      const tooltip = `${labelText}${seg.disagreement ? " • Model disagreement" : ""}`;

      decorations.push(
        Decoration.inline(pmRange.from, pmRange.to, {
          class: className,
          title: tooltip,
          "data-signal-label": seg.label,
          "data-segment-index": String(seg.index),
        }),
      );
    }
  }

  return DecorationSet.create(doc, decorations);
}

/**
 * Tiptap extension wrapping a pure ProseMirror DecorationSet plugin.
 * Never mutates the ProseMirror document, HTML serialization, or undo history.
 */
export const AiSignalHighlightExtension = Extension.create({
  name: "antAiSignalHighlight",

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: AI_SIGNAL_PLUGIN_KEY,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, prevSet) {
            const nextConfig = tr.getMeta(AI_SIGNAL_PLUGIN_KEY) as AiHighlightConfig | undefined;
            if (nextConfig) {
              return buildSignalDecorationSet(tr.doc, nextConfig);
            }
            if (tr.docChanged) {
              return prevSet.map(tr.mapping, tr.doc);
            }
            return prevSet;
          },
        },
        props: {
          decorations(state) {
            return AI_SIGNAL_PLUGIN_KEY.getState(state) ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});
