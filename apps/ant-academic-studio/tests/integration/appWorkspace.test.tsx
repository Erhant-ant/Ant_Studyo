import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/App";
import { BrowserPreviewWorkspaceClient } from "../../src/lib/ipc/client";

describe("App Phase 2 Design System & 3-Panel Workspace Integration", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("supports 3-panel layout, keyboard panel resizing, tabs, Command Palette (Ctrl+K), Settings, and local CRUD", async () => {
    const user = userEvent.setup();
    const client = new BrowserPreviewWorkspaceClient();

    render(<App client={client} />);

    // Verify 3-panel landmarks exist
    expect(screen.getByRole("navigation", { name: "Belge gezinme paneli" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Sağ inceleme paneli" })).toBeInTheDocument();

    // Verify right panel keyboard resizing (ArrowLeft widens right panel by 16px)
    const separator = screen.getByRole("separator", {
      name: "Sağ panel genişliğini yeniden boyutlandır",
    });
    expect(separator).toHaveAttribute("aria-valuenow", "340");
    separator.focus();
    await user.keyboard("{ArrowLeft}");
    expect(separator).toHaveAttribute("aria-valuenow", "356");

    // Verify Radix Tabs switching to Sistem (Diagnostics) and Tasarım (Signal Grammar)
    await user.click(screen.getByRole("tab", { name: "Sistem" }));
    expect(await screen.findByText(/Sıfır Bulut • Sıfır Telemetri/i)).toBeInTheDocument();
    expect(screen.getByText("http://127.0.0.1:11434")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Tasarım" }));
    expect(screen.getByText("Renk Körü Dostu Sinyal Grameri")).toBeInTheDocument();

    // Open Command Palette via Ctrl+K and switch to Scholarly Paper theme
    await user.keyboard("{Control>}k{/Control}");
    const paletteInput = await screen.findByLabelText("Komut ara");
    await user.type(paletteInput, "scholarly");
    await user.keyboard("{Enter}");
    expect(document.documentElement.dataset.theme).toBe("scholarly-paper");

    // Create, search (Turkish İ -> i), and delete a local document
    await user.type(screen.getByLabelText("Belge Başlığı"), "İstanbul Eğitim Araştırması");
    await user.type(
      screen.getByLabelText("Akademik Metin"),
      "İlk paragraf korelasyon analizini açıklar.",
    );
    await user.click(screen.getByRole("button", { name: "Yerel Depoya Kaydet" }));
    expect(await screen.findByText("İstanbul Eğitim Araştırması")).toBeInTheDocument();

    await user.type(screen.getByLabelText("FTS5 yerel belge araması"), "istanbul");
    expect(await screen.findByText("İstanbul Eğitim Araştırması")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Belgeyi sil: İstanbul Eğitim Araştırması" }),
    );
    await waitFor(() => {
      expect(screen.queryByText("İstanbul Eğitim Araştırması")).not.toBeInTheDocument();
    });

    // Open Settings Dialog, switch to English and Obsidian Slate
    await user.click(screen.getByRole("button", { name: "Ayarlar" }));
    await user.click(screen.getByRole("button", { name: "English (en-US)" }));
    await user.click(screen.getByRole("button", { name: /Obsidian Slate/i }));
    await user.click(screen.getByRole("button", { name: "Done" }));

    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dataset.theme).toBe("obsidian-slate");

    // Toggle Focus Mode via Ctrl+Shift+F hides sidebars cleanly
    await user.keyboard("{Control>}{Shift>}f{/Shift}{/Control}");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("renders honest ErrorAlert when diagnostics fail", async () => {
    const user = userEvent.setup();
    const brokenClient = new BrowserPreviewWorkspaceClient();
    brokenClient.getAppDiagnostics = async () => {
      throw new Error("Simulated SQLite error");
    };

    render(<App client={brokenClient} />);
    await user.click(screen.getByRole("tab", { name: "Sistem" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Simulated SQLite error");
  });
});
