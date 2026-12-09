import type { TextMetrics } from "../lib/ipc/schemas";

const wordSegmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter("tr", { granularity: "word" })
    : null;

const graphemeSegmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter("tr", { granularity: "grapheme" })
    : null;

const sentenceSegmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter("tr", { granularity: "sentence" })
    : null;

/**
 * Pure TypeScript Unicode-aware text metrics used as immediate client preview
 * and browser-mode counterpart to the Rust `unicode-segmentation` engine.
 */
export function computeTextMetrics(input: string): TextMetrics {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      graphemes: 0,
      sentences: 0,
      paragraphs: 0,
    };
  }

  let words = 0;
  if (wordSegmenter) {
    for (const seg of wordSegmenter.segment(input)) {
      if (seg.isWordLike) words += 1;
    }
  } else {
    words = trimmed.split(/\s+/).filter(Boolean).length;
  }

  const characters = Array.from(input).length;
  const charactersNoSpaces = Array.from(input).filter((ch) => !/\s/.test(ch)).length;

  let graphemes = characters;
  if (graphemeSegmenter) {
    graphemes = 0;
    for (const _ of graphemeSegmenter.segment(input)) {
      graphemes += 1;
    }
  }

  let sentences = 0;
  if (sentenceSegmenter) {
    for (const seg of sentenceSegmenter.segment(input)) {
      if (/\p{L}|\p{N}/u.test(seg.segment)) {
        sentences += 1;
      }
    }
  } else {
    sentences = trimmed.split(/[.!?]+/).filter((part) => part.trim().length > 0).length;
  }

  const paragraphs = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0).length;

  return {
    words,
    characters,
    charactersNoSpaces,
    graphemes,
    sentences,
    paragraphs,
  };
}
