import { describe, expect, it } from "vitest";
import {
  filterAcademicPhrases,
  LOCAL_ACADEMIC_PHRASEBANK,
  type PhraseCategory,
} from "../../src/features/citations/academicPhrasebank";
import { analyzeApa7AndStructure } from "../../src/features/citations/apa7Checker";
import {
  formatInTextApa7,
  formatReferenceApa7,
  isValidDoiSyntax,
  MAX_REFERENCE_FILE_BYTES,
  normalizeDoi,
  parseBibtex,
  parseCslJson,
  parseReferenceFile,
  parseRis,
} from "../../src/features/citations/zoteroParsers";
import type { ReferenceRecord } from "../../src/lib/ipc/schemas";

describe("Zotero parsers & APA 7 formatters (Phase 9)", () => {
  it("parses BibTeX (.bib) exports including Turkish diacritics and formats APA 7", () => {
    const bib = `
@article{yilmaz2024egitim,
  author = {Yılmaz, Ahmet and Kaya, Zeynep and Demir, Can},
  title = {Akademik Yazımda Yapay Zekâ Sinyallerinin Değerlendirilmesi},
  journal = {Eğitim ve Bilim},
  year = {2024},
  volume = {49},
  number = {2},
  pages = {112--128},
  doi = {https://doi.org/10.1007/s40979-024-00100-1}
}
`;
    const parsed = parseBibtex(bib);
    expect(parsed).toHaveLength(1);
    const first = parsed[0];
    expect(first?.citekey).toBe("yilmaz2024egitim");
    expect(first?.year).toBe("2024");
    expect(first?.doi).toBe("10.1007/s40979-024-00100-1");

    const record: ReferenceRecord = {
      id: "r1",
      citekey: first?.citekey ?? "",
      title: first?.title ?? "",
      authorsJson: first?.authorsJson ?? "[]",
      year: first?.year ?? "",
      venue: first?.venue ?? "",
      doi: first?.doi ?? "",
      cslJson: first?.cslJson ?? "{}",
      sourceFormat: "bibtex",
      verifiedStatus: "unverified",
      createdAt: new Date().toISOString(),
    };

    expect(formatInTextApa7(record, "tr-TR")).toBe("(Yılmaz vd., 2024)");
    expect(formatInTextApa7(record, "en-US")).toBe("(Yılmaz et al., 2024)");
    const apaEntry = formatReferenceApa7(record, "tr-TR");
    expect(apaEntry).toContain("Yılmaz, A., Kaya, Z., & Demir, C. (2024).");
    expect(apaEntry).toContain("https://doi.org/10.1007/s40979-024-00100-1");
  });

  it("parses RIS (.ris) and CSL-JSON (.json) files and enforces 5 MB DoS limit", () => {
    const ris = [
      "TY  - JOUR",
      "AU  - Smith, Elena",
      "AU  - Chen, Wei",
      "TI  - Local-First Scientific Editing Workflows",
      "PY  - 2023",
      "JO  - Open Research Software",
      "DO  - 10.5334/jors.410",
      "ER  -",
    ].join("\n");

    const fromRis = parseRis(ris);
    expect(fromRis).toHaveLength(1);
    expect(fromRis[0]?.doi).toBe("10.5334/jors.410");

    const csl = JSON.stringify([
      {
        id: "liang2023gpt",
        title: "GPT detectors are biased against non-native English writers",
        author: [{ family: "Liang", given: "Weixin" }],
        issued: { "date-parts": [[2023]] },
        "container-title": "Patterns",
        DOI: "10.1016/j.patter.2023.100779",
      },
    ]);
    const fromCsl = parseCslJson(csl);
    expect(fromCsl).toHaveLength(1);
    expect(fromCsl[0]?.citekey).toBe("liang2023gpt");
    expect(fromCsl[0]?.year).toBe("2023");

    expect(parseReferenceFile("zotero.bib", "@book{k1, title={Deneme}, year={2022}}")).toHaveLength(
      1,
    );
    expect(() => parseBibtex("a".repeat(MAX_REFERENCE_FILE_BYTES + 1))).toThrow(/5 MB/i);
  });

  it("normalizes and strictly validates DOI syntax", () => {
    expect(normalizeDoi("doi: 10.1007/s40979-026-00226-w.")).toBe("10.1007/s40979-026-00226-w");
    expect(isValidDoiSyntax("10.1007/s40979-026-00226-w")).toBe(true);
    expect(isValidDoiSyntax("10.1000/../etc/passwd")).toBe(false);
    expect(isValidDoiSyntax("10.12/bad")).toBe(false);
  });
});

describe("APA 7 cross-checker, structure verifier & Özet/Abstract consistency (Phase 9)", () => {
  it("flags missing citations, uncited entries, duplicates, malformed DOIs, and Özet/Abstract numeric mismatch", () => {
    const libraryRef: ReferenceRecord = {
      id: "lib-1",
      citekey: "yilmaz2024",
      title: "Türkçe Akademik Yazım Analizi",
      authorsJson: JSON.stringify(["Yılmaz, Ahmet"]),
      year: "2024",
      venue: "Eğitim Dergisi",
      doi: "10.1000/tr.2024.01",
      cslJson: "{}",
      sourceFormat: "bibtex",
      verifiedStatus: "unverified",
      createdAt: new Date().toISOString(),
    };

    const manuscript = [
      "Özet",
      "Bu çalışmada 240 lisans öğrencisi ile nicel anket yürütülmüştür.",
      "",
      "Abstract",
      "This study surveyed 180 undergraduate students using a quantitative design.",
      "",
      "Giriş",
      "Önceki bulgular tutarlıdır (Yılmaz, 2024; Demir, 2022). Ayrıca Kaya & Arslan (2023) benzer eğilimler raporlamıştır.",
      "Hatalı DOI adayı: 10.12/eksik",
      "",
      "Yöntem",
      "Örneklem güç analiziyle belirlenmiştir.",
      "",
      "Kaynakça",
      "Demir, A. (2022). Örnek Çalışma. Bilim Dergisi. https://doi.org/10.1000/demir.2022",
      "Demir, A. (2022). Örnek Çalışma. Bilim Dergisi. https://doi.org/10.1000/demir.2022",
      "Öztürk, M. (2021). Metinde Kullanılmayan Kaynak. Akademi Yayını.",
    ].join("\n");

    const report = analyzeApa7AndStructure({
      text: manuscript,
      docLanguage: "tr-TR",
      uiLocale: "tr-TR",
      profile: "article",
      libraryReferences: [libraryRef],
    });

    expect(report.hasBibliographyHeader).toBe(true);
    expect(report.inTextCitations.length).toBeGreaterThanOrEqual(3);
    // Yılmaz (2024) and Kaya (2023) are missing in bibliography; Yılmaz matches libraryRef
    const missingYilmaz = report.missingInBibliography.find(
      (m) => m.citation.surname === "Yılmaz" && m.citation.year === "2024",
    );
    expect(missingYilmaz?.matchedLibraryRef?.id).toBe("lib-1");
    // Öztürk (2021) is uncited in body
    expect(report.uncitedInBody.some((u) => u.surname === "Öztürk")).toBe(true);
    // Demir (2022) is duplicated in bibliography
    expect(report.duplicateEntries).toHaveLength(1);
    // Malformed DOI caught alongside valid DOI
    expect(report.validDoisCount).toBe(2);
    expect(report.invalidDois.some((d) => d.includes("10.12/eksik"))).toBe(true);
    // Narrative "&" hint detected
    expect(report.formatHints.some((h) => h.code === "apa7_narrative_conjunction")).toBe(true);
    // Abstract numeric mismatch (240 vs 180)
    expect(report.abstractConsistency.hasTrAbstract).toBe(true);
    expect(report.abstractConsistency.hasEnAbstract).toBe(true);
    expect(report.abstractConsistency.numericMismatch).toBe(true);
    // Required sections check
    expect(report.structuralSections.find((s) => s.key === "method")?.present).toBe(true);
    expect(report.structuralSections.find((s) => s.key === "results")?.present).toBe(false);
  });
});

describe("Local Academic Phrasebank (TR/EN, 9 rhetorical functions)", () => {
  it("covers all 9 rhetorical categories in both tr-TR and en-US with Turkish-safe filtering", () => {
    const categories: PhraseCategory[] = [
      "purpose",
      "literature",
      "hypothesis",
      "methodology",
      "results",
      "discussion",
      "limitations",
      "conclusion",
      "transitions",
    ];
    for (const lang of ["tr-TR", "en-US"] as const) {
      for (const cat of categories) {
        const items = LOCAL_ACADEMIC_PHRASEBANK.filter(
          (p) => p.language === lang && p.category === cat,
        );
        expect(items.length).toBeGreaterThanOrEqual(3);
      }
    }

    // Turkish İ/ı case-insensitive search ("İLİSKİ" -> "ilişki")
    const hits = filterAcademicPhrases({
      language: "tr-TR",
      category: "results",
      query: "İLİŞKİ",
    });
    expect(hits.length).toBeGreaterThanOrEqual(1);
  });
});
