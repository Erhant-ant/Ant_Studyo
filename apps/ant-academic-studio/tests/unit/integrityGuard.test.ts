import { describe, expect, it } from "vitest";
import {
  evaluateIntegrityDeterministicClient,
  extractManuscriptProtectedEntities,
} from "../../src/features/integrity-guard/deterministicIntegrityGuard";

describe("Phase 8 Client-Side Scientific Integrity Guard", () => {
  it("extracts real manuscript protected entity counts across Turkish academic text", () => {
    const text =
      "Yılmaz ve Kaya (2024) tarafından incelenen örneklemde (n = 240; r = 0,42; p < 0,05; α = 0,88) " +
      "iki değişken arasında anlamlı bir ilişki bulunmamaktadır (%45,5). " +
      "Kaynak: https://doi.org/10.1007/s40979-026-00226-w (Demir, 2023).";

    const counts = extractManuscriptProtectedEntities(text, "tr-TR");
    expect(counts.numbersCount).toBeGreaterThanOrEqual(5);
    expect(counts.statisticsCount).toBeGreaterThanOrEqual(4);
    expect(counts.citationsCount).toBeGreaterThanOrEqual(2);
    expect(counts.doisUrlsCount).toBeGreaterThanOrEqual(2);
    expect(counts.negationsCount).toBeGreaterThanOrEqual(1);
    expect(counts.correlationsCount).toBeGreaterThanOrEqual(1);
  });

  it("blocks numeric, statistical, citation, DOI, negation, and correlation->causation violations", () => {
    const cause = evaluateIntegrityDeterministicClient({
      original: "İki değişken arasında ilişki bulunmaktadır.",
      suggested: "Birinci değişken ikinci değişkeni etkilemektedir.",
      language: "tr-TR",
    });
    expect(cause.status).toBe("blocked");
    expect(cause.violations.some((v) => v.code === "causality_shift")).toBe(true);
    expect(cause.minilm_used).toBe(false);
    expect(cause.semantic_not_standalone_proof).toBe(true);

    const numCite = evaluateIntegrityDeterministicClient({
      original: "Bulgular anlamlıdır (Yılmaz, 2024; p < 0,05; n = 120).",
      suggested: "Bulgular anlamlıdır (p < 0,01; n = 120).",
      language: "tr-TR",
    });
    expect(numCite.status).toBe("blocked");
    expect(numCite.violations.some((v) => v.code === "number_or_percentage_altered")).toBe(true);
    expect(numCite.violations.some((v) => v.code === "statistic_or_sample_altered")).toBe(true);
    expect(numCite.violations.some((v) => v.code === "citation_or_author_altered")).toBe(true);

    const neg = evaluateIntegrityDeterministicClient({
      original: "There is no significant association between variables.",
      suggested: "There is a significant association between variables.",
      language: "en-US",
    });
    expect(neg.status).toBe("blocked");
    expect(neg.violations.some((v) => v.code === "negation_flipped")).toBe(true);
  });

  it("warns on unstated directionality and passes safe academic style improvements", () => {
    const dir = evaluateIntegrityDeterministicClient({
      original: "İki değişken arasında anlamlı bir ilişki saptanmıştır (r = 0,44; p < 0,05).",
      suggested:
        "İki değişken arasında pozitif ve anlamlı bir ilişki belirlenmiştir (r = 0,44; p < 0,05).",
      language: "tr-TR",
    });
    expect(dir.status).toBe("warn");
    expect(dir.violations.some((v) => v.code === "direction_or_significance_added")).toBe(true);

    const safe = evaluateIntegrityDeterministicClient({
      original: "Bu yöntem bayağı etkili sonuçlar vermiştir (n = 240; p < 0,05).",
      suggested: "Bu yöntem oldukça etkili sonuçlar sunmuştur (n = 240; p < 0,05).",
      language: "tr-TR",
    });
    expect(safe.status).toBe("pass");
    expect(safe.violations).toHaveLength(0);
  });
});
