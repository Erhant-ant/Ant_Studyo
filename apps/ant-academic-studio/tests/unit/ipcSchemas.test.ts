import { describe, expect, it } from "vitest";
import { BrowserPreviewWorkspaceClient } from "../../src/lib/ipc/client";
import {
  AiDetectionResultSchema,
  AiPerformanceProfileSchema,
  AiProbeInputSchema,
  AiRuntimeStatusSchema,
  CreateDocumentInputSchema,
} from "../../src/lib/ipc/schemas";

describe("IPC Zod schemas and BrowserPreviewWorkspaceClient", () => {
  it("rejects empty titles, unsupported languages, and invalid AI profiles/targets", () => {
    expect(
      CreateDocumentInputSchema.safeParse({
        title: "   ",
        language: "tr-TR",
        profile: "article",
        contentText: "Metin",
      }).success,
    ).toBe(false);

    expect(
      CreateDocumentInputSchema.safeParse({
        title: "Valid",
        language: "fr-FR",
        profile: "article",
        contentText: "Text",
      }).success,
    ).toBe(false);

    expect(AiPerformanceProfileSchema.safeParse("economic").success).toBe(true);
    expect(AiPerformanceProfileSchema.safeParse("turbo").success).toBe(false);
    expect(AiProbeInputSchema.safeParse({ target: "ollama_qwen" }).success).toBe(true);
    expect(AiProbeInputSchema.safeParse({ target: "deepseek" }).success).toBe(false);
  });

  it("supports create, update, Turkish search, non-destructive version restore, delete, and honest browser AI guard", async () => {
    const client = new BrowserPreviewWorkspaceClient();
    const diag = await client.getAppDiagnostics();

    expect(diag.runtime).toBe("browser-preview");
    expect(diag.database.schemaVersion).toBe(4);
    expect(diag.security.localOnly).toBe(true);
    expect(diag.security.telemetryEnabled).toBe(false);

    const aiStatus = AiRuntimeStatusSchema.parse(await client.getAiRuntimeStatus(false));
    expect(aiStatus.workerRunning).toBe(false);
    expect(aiStatus.offlineEnforced).toBe(true);
    expect(aiStatus.trustRemoteCode).toBe(false);
    await expect(client.setAiPerformanceProfile("economic")).resolves.toBe("economic");
    await expect(client.runAiModelProbe({ target: "minilm" })).rejects.toThrow(
      /native Tauri desktop runtime/i,
    );
    await expect(client.runAiDetection({ text: "Örnek akademik metin." })).rejects.toThrow(
      /native Tauri desktop runtime/i,
    );
    await expect(
      client.verifyDoiMetadata({
        doi: "10.1007/s40979-026-00226-w",
        explicitUserConsent: false,
      }),
    ).rejects.toThrow(/explicitUserConsent/i);
    await expect(
      client.verifyDoiMetadata({
        doi: "10.1007/s40979-026-00226-w",
        explicitUserConsent: true,
      }),
    ).rejects.toThrow(/native Tauri desktop runtime/i);

    // Zod schema MUST reject fabricated non-null 3-class mixed_signal from binary classifiers
    const fabricatedMixed = AiDetectionResultSchema.safeParse({
      engine: "ant-ai-detector-v1",
      detected_language: "tr",
      models_used: ["berturk", "xlmr"],
      model_versions: {},
      norm_v2_mode: "canonical_turkish_unicode_compat",
      norm_v2_upstream_verified: false,
      calibration_status: "uncalibrated_heuristic_temperature",
      duration_ms: 100,
      ram_rss_mb: 500,
      document_classification: {
        label: "mixed",
        confidence_band: "moderate",
        calibration_status: "uncalibrated_heuristic_temperature",
        low_context_warning: false,
        disagreement_detected: false,
        mixed_derivation: "segment_composition_only",
        signal_scores: { human_signal: 0.4, ai_signal: 0.4, mixed_signal: 0.2 },
        detector_summaries: [],
      },
      segment_distribution: {
        total_segments: 1,
        analyzed_segments: 1,
        excluded_segments: 0,
        insufficient_segments: 0,
        qualified_words: 150,
        excluded_words: 0,
        human_aligned_words: 75,
        ai_aligned_words: 75,
        mixed_or_uncertain_words: 0,
        unscored_or_excluded_words: 0,
        human_aligned_pct: 50,
        ai_aligned_pct: 50,
        mixed_or_uncertain_pct: 0,
        unscored_or_excluded_pct: 0,
      },
      segments: [],
      warnings: ["not_authorship_proof"],
    });
    expect(fabricatedMixed.success).toBe(false);

    const created = await client.createDocument({
      title: "İstatistiksel Yöntem Bölümü",
      language: "tr-TR",
      profile: "thesis",
      contentText: "Korelasyon katsayısı r = 0.61 olarak hesaplanmıştır.",
      contentHtml: "<p>Korelasyon katsayısı r = 0.61 olarak hesaplanmıştır.</p>",
    });

    expect(created.wordCount).toBeGreaterThanOrEqual(6);

    const v1 = await client.saveDocumentVersion({
      documentId: created.id,
      contentText: created.contentText,
      contentHtml: created.contentHtml,
      triggerReason: "manual",
    });

    const updated = await client.updateDocument({
      id: created.id,
      title: created.title,
      language: created.language,
      profile: created.profile,
      contentText: "Regresyon modeli güncellenmiştir.",
      contentHtml: "<p>Regresyon modeli güncellenmiştir.</p>",
    });
    expect(updated.contentText).toBe("Regresyon modeli güncellenmiştir.");

    const restored = await client.restoreDocumentVersion(created.id, v1.id);
    expect(restored.contentText).toContain("Korelasyon katsayısı");

    const history = await client.listDocumentVersions(created.id);
    expect(history).toHaveLength(2);
    expect(history.some((v) => v.triggerReason === "before_restore")).toBe(true);

    const hits = await client.searchDocuments("istatistiksel");
    expect(hits).toHaveLength(1);
    expect(hits[0]?.id).toBe(created.id);

    const deleted = await client.deleteDocument(created.id);
    expect(deleted).toBe(true);
    expect(await client.listDocuments()).toHaveLength(0);
  });
});
