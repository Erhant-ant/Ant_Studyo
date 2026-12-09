import { describe, expect, it } from "vitest";
import {
  analyzeWritingDeterministic,
  computeSpanHash,
  extractSelectionSentenceContext,
} from "../../src/features/writing-assistant/deterministicRules";

describe("Phase 7 Deterministic TR/EN Academic Writing Engine", () => {
  it("detects Turkish spelling, punctuation, capitalization (i->İ), and academic style issues", () => {
    const text =
      "Bu çalışmada herkez  bir çok veriyi  incelemiştir ,sonuç çok iyi olmuştur. istanbul örneklemi incelenmiştir.";
    const res = analyzeWritingDeterministic({
      text,
      docLanguage: "tr-TR",
      uiLocale: "tr-TR",
      profile: "article",
    });

    const codes = new Set(res.suggestions.map((s) => s.ruleCode));
    expect(codes.has("tr_common_typo")).toBe(true); // herkez -> herkes
    expect(codes.has("tr_compound_spelling")).toBe(true); // bir çok -> birçok
    expect(codes.has("double_space")).toBe(true);
    expect(codes.has("space_before_punct")).toBe(true);
    expect(codes.has("informal_expression")).toBe(true); // çok iyi
    expect(codes.has("sentence_capitalization")).toBe(true); // istanbul -> İstanbul

    const cap = res.suggestions.find((s) => s.ruleCode === "sentence_capitalization");
    expect(cap?.originalText).toBe("istanbul");
    expect(cap?.suggestedText).toBe("İstanbul");

    // Verify every suggestion maps verbatim to its exact character range
    for (const s of res.suggestions) {
      expect(text.slice(s.startChar, s.endChar)).toBe(s.originalText);
    }
  });

  it("protects DOIs, decimals, citations, and Turkish reduplications from false positives", () => {
    const text =
      "Katılımcılar yavaş yavaş yanıt vermiş ve sonuçlar anlamlı bulunmuştur (Yılmaz, 2024; p < 0,05; r = 0.42). " +
      "Kaynak bağlantısı https://doi.org/10.1007/s40979-026-00226-w adresindedir.";
    const res = analyzeWritingDeterministic({
      text,
      docLanguage: "tr-TR",
      uiLocale: "tr-TR",
      profile: "thesis",
    });

    expect(res.suggestions.filter((s) => s.ruleCode === "repeated_word")).toHaveLength(0);
    expect(res.suggestions.filter((s) => s.ruleCode === "missing_space_after_punct")).toHaveLength(
      0,
    );
  });

  it("detects English typos, epistemic overclaiming, long sentences (>40 words), and computes Flesch score", () => {
    const longSentence =
      "Furthermore this experimental study examines teh longitudinal progression of " +
      "graduate writing fluency across multiple institutional contexts and proves beyond doubt " +
      "that sustained methodological mentorship combined with iterative peer feedback yields " +
      "measurable gains in structural coherence, analytical precision, disciplinary vocabulary, " +
      "citation accuracy, theoretical framing, and empirical clarity across cohorts.";
    const res = analyzeWritingDeterministic({
      text: longSentence,
      docLanguage: "en-US",
      uiLocale: "en-US",
      profile: "article",
    });

    const codes = new Set(res.suggestions.map((s) => s.ruleCode));
    expect(codes.has("en_common_typo")).toBe(true);
    expect(codes.has("overclaiming_certainty")).toBe(true);
    expect(codes.has("long_sentence")).toBe(true);
    expect(res.readability.formula).toBe("flesch_en");
    expect(res.readability.score).not.toBeNull();
    expect(res.readability.longSentenceCount).toBe(1);

    const overclaim = res.suggestions.find((s) => s.ruleCode === "overclaiming_certainty");
    expect(overclaim?.validationWarning).toBeTruthy();
  });

  it("respects personal dictionary terms and persisted ignored span hashes", () => {
    const text = "Araştırmada herkez yeni yaklaşımı incelemiştir.";
    const base = analyzeWritingDeterministic({
      text,
      docLanguage: "tr-TR",
      uiLocale: "tr-TR",
      profile: "article",
    });
    const typo = base.suggestions.find((s) => s.ruleCode === "tr_common_typo");
    expect(typo).toBeDefined();

    // Suppress via personal dictionary
    const withDict = analyzeWritingDeterministic({
      text,
      docLanguage: "tr-TR",
      uiLocale: "tr-TR",
      profile: "article",
      personalDictionaryTerms: new Set(["herkez"]),
    });
    expect(withDict.suggestions.filter((s) => s.ruleCode === "tr_common_typo")).toHaveLength(0);

    // Suppress via ignored_rules span_hash
    const hash = computeSpanHash("tr_common_typo", "herkez");
    const withIgnored = analyzeWritingDeterministic({
      text,
      docLanguage: "tr-TR",
      uiLocale: "tr-TR",
      profile: "article",
      ignoredSpanHashes: new Set([hash]),
    });
    expect(withIgnored.suggestions.filter((s) => s.ruleCode === "tr_common_typo")).toHaveLength(0);
  });

  it("extracts enclosing sentence context for contextual word recommendations and avoids fabricated readability on short text", () => {
    const text =
      "İlk cümle yöntemi özetler. İkinci cümlede etkili bir deneysel tasarım kullanılmıştır. Son cümle tartışmayı sunar.";
    const ctx = extractSelectionSentenceContext(text, "etkili");
    expect(ctx?.sentence).toBe("İkinci cümlede etkili bir deneysel tasarım kullanılmıştır.");

    const shortRes = analyzeWritingDeterministic({
      text: "Kısa başlık.",
      docLanguage: "tr-TR",
      uiLocale: "tr-TR",
      profile: "article",
    });
    expect(shortRes.readability.score).toBeNull();
    expect(shortRes.readability.levelKey).toBe("insufficient");
  });
});
