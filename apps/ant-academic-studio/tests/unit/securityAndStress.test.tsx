import { readFileSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";
import { markdownToAcademicHtml } from "../../src/core/documentCodec";
import {
  DOCX_SECURITY_LIMITS,
  sanitizeAcademicHtml,
  sanitizeExportFilename,
  validateDocxZipSafety,
} from "../../src/core/documentSecurity";
import { computeTextMetrics } from "../../src/core/textMetrics";
import { WorkspaceErrorBoundary } from "../../src/design-system/ErrorBoundary";
import { analyzeApa7AndStructure } from "../../src/features/citations/apa7Checker";
import { parseBibtex, parseCslJson, parseRis } from "../../src/features/citations/zoteroParsers";
import {
  evaluateIntegrityDeterministicClient,
  extractManuscriptProtectedEntities,
} from "../../src/features/integrity-guard/deterministicIntegrityGuard";
import { analyzeWritingDeterministic } from "../../src/features/writing-assistant/deterministicRules";

const SECRET_PROSE_TOKEN = "GIZLI_TEZ_METNI_998877";

function ThrowingChild(): never {
  throw new TypeError(`Failure near ${SECRET_PROSE_TOKEN}`);
}

function build50kWordThesis(): string {
  const paragraph =
    "Bu araştırmada üniversite öğrencilerinin akademik yazım öz-yeterlik düzeyleri ile " +
    "eleştirel düşünme eğilimleri arasındaki ilişki incelenmiştir (Yılmaz, 2024; Demir, 2022). " +
    "Nicel veriler 240 katılımcıdan toplanmış olup istatistiksel anlamlılık saptanmıştır (r = 0,42; p < 0,05). " +
    "Furthermore, cross-cohort evidence indicates consistent methodological reliability across graduate writing programs (Smith et al., 2023).";
  // ~49 words per paragraph -> 1,050 paragraphs = ~51,500 words (~410 KB)
  const sections = [
    "Özet\nBu tez çalışmasında 240 katılımcı incelenmiştir.",
    "Abstract\nThis thesis examined 240 participants.",
    "Giriş",
    ...Array.from({ length: 1050 }, (_, i) =>
      i % 250 === 0 ? `Bölüm ${i / 250 + 1}\n${paragraph}` : paragraph,
    ),
    "Kaynakça\nYılmaz, A. (2024). Akademik Yazım. Eğitim Dergisi. https://doi.org/10.1000/yilmaz.2024\nDemir, B. (2022). Eleştirel Düşünme. Bilim Dergisi.\nSmith, J. (2023). Graduate Writing. Academic Press.",
  ];
  return sections.join("\n\n");
}

describe("Phase 10 Security Audit — XSS, DOCX, Unicode/ReDoS, CSP & Capabilities", () => {
  it("strips XSS vectors, event handlers, javascript: URIs, iframes, and style tags", () => {
    const hostileHtml = [
      "<p>Güvenli akademik paragraf</p>",
      "<script>window.__pwned = true;</script>",
      '<img src="x" onerror="alert(1)" />',
      "<svg onload=\"fetch('https://evil.example')\"></svg>",
      '<iframe src="javascript:alert(1)"></iframe>',
      '<a href="javascript:alert(1)">tıkla</a>',
      "<style>body { display: none !important; }</style>",
      '<object data="evil.swf"></object>',
    ].join("");

    const clean = sanitizeAcademicHtml(hostileHtml);
    expect(clean).toContain("Güvenli akademik paragraf");
    expect(clean).not.toMatch(/<script|<iframe|<svg|<style|<object|onerror|onload|javascript:/i);

    const fromMd = markdownToAcademicHtml(
      "# Başlık\n\n<img src=x onerror=alert(1)> Metin <script>evil()</script>",
    );
    // Raw HTML tags inside Markdown must be entity-escaped into inert plain text
    expect(fromMd).not.toMatch(/<script|<img/i);
    expect(fromMd).toContain("&lt;script&gt;");
  });

  it("blocks DOCX zip bombs, excessive entries, zip-slip traversal, XXE entities, and reserved Windows names", async () => {
    // 1. Zip-slip traversal
    const slipZip = new JSZip();
    slipZip.file("../word/document.xml", "<w:document/>");
    await expect(
      validateDocxZipSafety(await slipZip.generateAsync({ type: "arraybuffer" })),
    ).rejects.toThrow(/Unsafe ZIP entry path/i);

    // 2. High compression ratio zip bomb (1 MB of repeating zeroes compresses > 100x)
    const bombZip = new JSZip();
    bombZip.file("word/document.xml", "A".repeat(2 * 1024 * 1024));
    await expect(
      validateDocxZipSafety(
        await bombZip.generateAsync({
          type: "arraybuffer",
          compression: "DEFLATE",
          compressionOptions: { level: 9 },
        }),
      ),
    ).rejects.toThrow(/compression ratio|zip bomb/i);

    // 3. Entry count flood (> MAX_FILES = 500)
    const floodZip = new JSZip();
    for (let i = 0; i < DOCX_SECURITY_LIMITS.MAX_FILES + 5; i += 1) {
      floodZip.file(`word/f${i}.xml`, "<x/>");
    }
    await expect(
      validateDocxZipSafety(await floodZip.generateAsync({ type: "arraybuffer" })),
    ).rejects.toThrow(/maximum allowed entry count/i);

    // 4. XML XXE / Billion Laughs
    const xxeZip = new JSZip();
    xxeZip.file(
      "word/document.xml",
      '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol">]><w:document>&lol;</w:document>',
    );
    await expect(
      validateDocxZipSafety(await xxeZip.generateAsync({ type: "arraybuffer" })),
    ).rejects.toThrow(/DOCTYPE|ENTITY/i);

    // 5. Windows reserved names & path traversal in export filename
    expect(sanitizeExportFilename("CON", ".docx")).not.toMatch(/^CON\.docx$/i);
    expect(sanitizeExportFilename("NUL", ".md")).not.toMatch(/^NUL\.md$/i);
    const cleaned = sanitizeExportFilename("../../secret\\evil:name*", ".docx");
    expect(cleaned).not.toContain("..");
    expect(cleaned).not.toContain("/");
    expect(cleaned).not.toContain("\\");
  });

  it("survives malformed Unicode, NUL bytes, unpaired surrogates, and ReDoS inputs rapidly", () => {
    const hostileInputs = [
      `Akademik metin\u0000gizli\uD800surrogate ${"(".repeat(2500)} ${" ".repeat(4000)}`,
      `${"a\u0301".repeat(3000)} (Yılmaz, 2024) ${"10.1000/".repeat(500)}`,
      `herkez ${"ve ".repeat(1500)} çalışmaktadır.`,
    ];

    const t0 = performance.now();
    for (const sample of hostileInputs) {
      computeTextMetrics(sample);
      analyzeWritingDeterministic({
        text: sample,
        docLanguage: "tr-TR",
        uiLocale: "tr-TR",
        profile: "article",
      });
      extractManuscriptProtectedEntities(sample, "tr-TR");
      analyzeApa7AndStructure({
        text: sample,
        docLanguage: "tr-TR",
        uiLocale: "tr-TR",
        profile: "article",
        libraryReferences: [],
      });
      evaluateIntegrityDeterministicClient({
        original: sample.slice(0, 400),
        suggested: sample.slice(0, 400),
        language: "tr-TR",
      });
    }
    expect(parseBibtex("@article{broken, title={unterminated")).toEqual([]);
    expect(parseRis("TY  - JOUR\nTI  - Incomplete")).toHaveLength(1);
    expect(() => parseCslJson("{bad json")).toThrow();

    const elapsedMs = performance.now() - t0;
    expect(elapsedMs).toBeLessThan(2_500);
  });

  it("handles a 50,000+ word bilingual thesis cleanly within bounded latency (stress test)", () => {
    const thesis = build50kWordThesis();

    const tMetrics0 = performance.now();
    const metrics = computeTextMetrics(thesis);
    const metricsMs = performance.now() - tMetrics0;

    const tWriting0 = performance.now();
    const writing = analyzeWritingDeterministic({
      text: thesis,
      docLanguage: "tr-TR",
      uiLocale: "tr-TR",
      profile: "thesis",
    });
    const writingMs = performance.now() - tWriting0;

    const tEntities0 = performance.now();
    const entities = extractManuscriptProtectedEntities(thesis, "tr-TR");
    const entitiesMs = performance.now() - tEntities0;

    const tApa0 = performance.now();
    const apa = analyzeApa7AndStructure({
      text: thesis,
      docLanguage: "tr-TR",
      uiLocale: "tr-TR",
      profile: "thesis",
      libraryReferences: [],
    });
    const apaMs = performance.now() - tApa0;

    expect(metrics.words).toBeGreaterThanOrEqual(50_000);
    expect(entities.citationsCount).toBeGreaterThanOrEqual(2);
    expect(apa.inTextCitations.length).toBeGreaterThanOrEqual(3_000);
    expect(apa.missingInBibliography).toHaveLength(0);
    expect(writing.readability.wordCount).toBeGreaterThanOrEqual(50_000);

    expect(metricsMs).toBeLessThan(1_500);
    expect(writingMs).toBeLessThan(4_000);
    expect(entitiesMs).toBeLessThan(1_500);
    expect(apaMs).toBeLessThan(2_500);
  }, 15_000);

  it("enforces strict local-only CSP and least-privilege Tauri 2 capabilities on disk", () => {
    const appRoot = path.resolve(__dirname, "..", "..");
    const tauriConf = JSON.parse(
      readFileSync(path.join(appRoot, "src-tauri", "tauri.conf.json"), "utf-8"),
    ) as { app?: { security?: { csp?: string } } };
    const csp = tauriConf.app?.security?.csp ?? "";

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/https?:\/\//i);

    const caps = JSON.parse(
      readFileSync(path.join(appRoot, "src-tauri", "capabilities", "default.json"), "utf-8"),
    ) as { permissions?: string[] };
    expect(caps.permissions).toEqual(["core:default"]);
  });

  it("recovers cleanly via WorkspaceErrorBoundary without leaking user prose", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      render(
        <WorkspaceErrorBoundary>
          <ThrowingChild />
        </WorkspaceErrorBoundary>,
      );
      const alert = screen.getByRole("alert");
      expect(alert).toBeInTheDocument();
      expect(alert.textContent).toContain("TypeError");
      expect(alert.textContent).not.toContain(SECRET_PROSE_TOKEN);
      expect(screen.getByRole("button")).toBeInTheDocument();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
