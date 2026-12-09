import { describe, expect, it } from "vitest";
import { computeTextMetrics } from "../../src/core/textMetrics";

describe("computeTextMetrics", () => {
  it("returns zeros for blank or whitespace-only text", () => {
    expect(computeTextMetrics("   \n\t  ")).toEqual({
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      graphemes: 0,
      sentences: 0,
      paragraphs: 0,
    });
  });

  it("counts Turkish academic paragraphs, sentences, and words accurately", () => {
    const sample =
      "İstanbul Üniversitesi eğitim bilimleri araştırması tamamlanmıştır.\n\nBulgular istatistiksel olarak anlamlıdır (p < 0.05).";
    const metrics = computeTextMetrics(sample);

    expect(metrics.paragraphs).toBe(2);
    expect(metrics.sentences).toBe(2);
    expect(metrics.words).toBeGreaterThanOrEqual(11);
    expect(metrics.charactersNoSpaces).toBeLessThan(metrics.characters);
    expect(metrics.graphemes).toBeGreaterThan(0);
  });
});
