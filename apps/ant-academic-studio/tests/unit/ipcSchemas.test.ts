import { describe, expect, it } from "vitest";
import { BrowserPreviewWorkspaceClient } from "../../src/lib/ipc/client";
import { CreateDocumentInputSchema } from "../../src/lib/ipc/schemas";

describe("IPC Zod schemas and BrowserPreviewWorkspaceClient", () => {
  it("rejects empty titles and unsupported languages", () => {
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
  });

  it("supports create, Turkish case-insensitive search, and delete roundtrips", async () => {
    const client = new BrowserPreviewWorkspaceClient();
    const diag = await client.getAppDiagnostics();

    expect(diag.runtime).toBe("browser-preview");
    expect(diag.security.localOnly).toBe(true);
    expect(diag.security.telemetryEnabled).toBe(false);

    const created = await client.createDocument({
      title: "İstatistiksel Yöntem Bölümü",
      language: "tr-TR",
      profile: "thesis",
      contentText: "Korelasyon katsayısı r = 0.61 olarak hesaplanmıştır.",
    });

    expect(created.wordCount).toBeGreaterThanOrEqual(6);

    const hits = await client.searchDocuments("istatistiksel");
    expect(hits).toHaveLength(1);
    expect(hits[0]?.id).toBe(created.id);

    const deleted = await client.deleteDocument(created.id);
    expect(deleted).toBe(true);
    expect(await client.listDocuments()).toHaveLength(0);
  });
});
