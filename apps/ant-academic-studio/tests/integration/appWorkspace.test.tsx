import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../../src/App";
import { BrowserPreviewWorkspaceClient } from "../../src/lib/ipc/client";

describe("App Phase 1 Foundation Integration", () => {
  it("renders local diagnostics, switches TR/EN & theme, and creates/searches/deletes a document", async () => {
    const user = userEvent.setup();
    const client = new BrowserPreviewWorkspaceClient();

    render(<App client={client} />);

    // Diagnostics load cleanly
    expect(await screen.findByText(/%100 Yerel/i)).toBeInTheDocument();
    expect(screen.getByText("http://127.0.0.1:11434")).toBeInTheDocument();

    // Switch theme and verify root attribute
    const themeSelect = screen.getByLabelText("Tema");
    await user.selectOptions(themeSelect, "obsidian-slate");
    expect(document.documentElement.dataset.theme).toBe("obsidian-slate");

    // Create a Turkish draft document
    await user.type(screen.getByLabelText("Belge Başlığı"), "İstanbul Eğitim Araştırması");
    await user.type(
      screen.getByLabelText("Örnek Akademik Metin"),
      "İlk paragraf korelasyon analizini açıklar.",
    );
    await user.click(screen.getByRole("button", { name: "Yerel Depoya Kaydet" }));

    expect(await screen.findByText("İstanbul Eğitim Araştırması")).toBeInTheDocument();

    // Search with Turkish lowercase `i` matching `İ`
    await user.type(screen.getByLabelText("FTS5 Yerel Arama"), "istanbul");
    expect(await screen.findByText("İstanbul Eğitim Araştırması")).toBeInTheDocument();

    // Delete document and verify empty state
    await user.click(screen.getByRole("button", { name: "Sil: İstanbul Eğitim Araştırması" }));
    await waitFor(() => {
      expect(screen.queryByText("İstanbul Eğitim Araştırması")).not.toBeInTheDocument();
    });

    // Switch interface language to EN and verify <html lang>
    await user.click(screen.getByRole("button", { name: "EN" }));
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByText("Local Runtime & Security Posture")).toBeInTheDocument();
  });
});
