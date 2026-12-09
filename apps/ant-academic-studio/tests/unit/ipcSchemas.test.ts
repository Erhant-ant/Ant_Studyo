import { describe, expect, it } from "vitest";
import { BrowserPreviewWorkspaceClient } from "../../src/lib/ipc/client";
import {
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
    expect(diag.database.schemaVersion).toBe(2);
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
