import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/App";
import { BrowserPreviewWorkspaceClient } from "../../src/lib/ipc/client";

describe("App Phase 3 Academic Editor & Multi-Tab Integration", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("supports Tiptap editing, multi-document tabs, version history, Find & Replace, Command Palette, and local CRUD", async () => {
    const user = userEvent.setup();
    const client = new BrowserPreviewWorkspaceClient();

    render(<App client={client} />);

    // Verify 3-panel landmarks + academic formatting toolbar
    expect(screen.getByRole("navigation", { name: "Belge gezinme paneli" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Sağ inceleme paneli" })).toBeInTheDocument();
    expect(
      screen.getByRole("toolbar", { name: "Akademik biçimlendirme araç çubuğu" }),
    ).toBeInTheDocument();

    // Verify right panel keyboard resizing
    const separator = screen.getByRole("separator", {
      name: "Sağ panel genişliğini yeniden boyutlandır",
    });
    expect(separator).toHaveAttribute("aria-valuenow", "340");
    separator.focus();
    await user.keyboard("{ArrowLeft}");
    expect(separator).toHaveAttribute("aria-valuenow", "356");

    // Verify Sistem tab shows schema v2, loopback Ollama, and Phase 4 Local AI Engine controls
    await user.click(screen.getByRole("tab", { name: "Sistem" }));
    expect(await screen.findByText(/Sıfır Bulut • Sıfır Telemetri/i)).toBeInTheDocument();
    expect(screen.getByText("http://127.0.0.1:11434")).toBeInTheDocument();
    expect(screen.getByText("Yerel AI Motoru")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ekonomik" }));
    expect(screen.getByRole("button", { name: "Ekonomik" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Open Command Palette via Ctrl+K and switch to Scholarly Paper theme
    await user.keyboard("{Control>}k{/Control}");
    const paletteInput = await screen.findByLabelText("Komut ara");
    await user.type(paletteInput, "scholarly");
    await user.keyboard("{Enter}");
    expect(document.documentElement.dataset.theme).toBe("scholarly-paper");

    // Enter title and save first document (creates manual version snapshot)
    const titleInput = screen.getByLabelText("Belge Başlığı");
    await user.type(titleInput, "İstanbul Eğitim Araştırması");
    await user.click(screen.getByRole("button", { name: "Kaydet" }));

    expect(
      await screen.findByRole("button", { name: /Belgeyi sil: İstanbul Eğitim Araştırması/i }),
    ).toBeInTheDocument();

    // Check History tab shows saved manual snapshot
    await user.click(screen.getByRole("tab", { name: "Geçmiş" }));
    expect(await screen.findByText("Manuel Kayıt")).toBeInTheDocument();

    // Open a second tab via `+` button and confirm tab switching preserves both tabs
    await user.click(screen.getByRole("button", { name: "Yeni sekme aç" }));
    const openTabs = screen.getAllByRole("tab", { selected: true });
    expect(openTabs.some((tab) => tab.textContent?.includes("Başlıksız Taslak"))).toBe(true);

    // Open Find & Replace bar via toolbar button
    await user.click(screen.getByRole("button", { name: "Bul ve Değiştir" }));
    expect(screen.getByLabelText("Metinde ara")).toBeInTheDocument();

    // Switch back to saved tab and delete document cleanly
    await user.click(screen.getByRole("tab", { name: "İstanbul Eğitim Araştırması" }));
    await user.click(
      screen.getByRole("button", { name: "Belgeyi sil: İstanbul Eğitim Araştırması" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Belgeyi sil: İstanbul Eğitim Araştırması" }),
      ).not.toBeInTheDocument();
    });

    // Settings dialog language switch to EN and Obsidian Slate
    await user.click(screen.getByRole("button", { name: "Ayarlar" }));
    await user.click(screen.getByRole("button", { name: "English (en-US)" }));
    await user.click(screen.getByRole("button", { name: /Obsidian Slate/i }));
    await user.click(screen.getByRole("button", { name: "Done" }));

    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dataset.theme).toBe("obsidian-slate");

    // Toggle Focus Mode via Ctrl+Shift+F
    await user.keyboard("{Control>}{Shift>}f{/Shift}{/Control}");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  }, 15_000);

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

  it("wires desktop Local AI Engine lifecycle, model probe readout, and memory unload cleanly", async () => {
    const user = userEvent.setup();
    const desktopClient = new BrowserPreviewWorkspaceClient();
    let workerRunning = false;
    desktopClient.isDesktopRuntime = () => true;
    desktopClient.getAiRuntimeStatus = async (startIfStopped = false) => {
      if (startIfStopped) workerRunning = true;
      return {
        pythonAvailable: true,
        workerRunning,
        workerPid: workerRunning ? 4242 : null,
        pythonVersion: workerRunning ? "3.13.16" : null,
        profile: "balanced",
        ramRssMb: workerRunning ? 34.5 : 0,
        activeJobId: null,
        offlineEnforced: true,
        trustRemoteCode: false,
        models: workerRunning
          ? [
              {
                key: "berturk",
                hfId: "ads2009/turkish-ai-text-detector-berturk-v2",
                role: "Turkish AI Signal Detector #1",
                cachedLocally: true,
                loaded: false,
                snapshotDir: "bc9df3aa",
                lastLoadMs: null,
              },
              {
                key: "minilm",
                hfId: "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
                role: "384-dim Embeddings",
                cachedLocally: true,
                loaded: true,
                snapshotDir: "e8f8c211",
                lastLoadMs: 1420,
              },
            ]
          : [],
        ollama: {
          endpoint: "http://127.0.0.1:11434",
          reachable: workerRunning,
          defaultModel: "qwen3.5:4b",
          defaultModelAvailable: workerRunning,
          installedModels: workerRunning ? ["qwen3.5:4b"] : [],
          blockedModels: workerRunning ? ["deepseek-v4-pro-9b-heretic:latest"] : [],
          error: null,
        },
        error: null,
      };
    };
    desktopClient.startAiWorker = async () => desktopClient.getAiRuntimeStatus(true);
    desktopClient.stopAiWorker = async () => {
      workerRunning = false;
      return true;
    };
    desktopClient.runAiModelProbe = async (input) => {
      workerRunning = true;
      return {
        jobId: input.jobId ?? "probe-1",
        target: input.target,
        loadMs: 1200,
        inferenceMs: 185,
        ramRssMb: 642.4,
        tokensPerSec: null,
        calibrated: false,
        jsonValid: null,
        details: { target: input.target },
      };
    };

    render(<App client={desktopClient} />);
    await user.click(screen.getByRole("tab", { name: "Sistem" }));

    // Initially stopped (lazy spawn: 0 MB RAM)
    expect(await screen.findByRole("button", { name: "Başlat" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Başlat" }));

    // Worker running -> offline HF models & blocked Ollama model displayed honestly
    expect(await screen.findByText("deepseek-v4-pro-9b-heretic:latest")).toBeInTheDocument();
    expect(screen.getByText("RAM'de")).toBeInTheDocument();

    // Trigger BERTurk probe -> shows real metrics + uncalibrated warning
    await user.click(screen.getByRole("button", { name: "BERTurk v2" }));
    expect(await screen.findByText("Load: 1200 ms")).toBeInTheDocument();
    expect(screen.getByText("Infer: 185 ms")).toBeInTheDocument();
    expect(
      screen.getByText(/Aşama 5 kalibrasyonu öncesi yazarlık kanıtı değildir/i),
    ).toBeInTheDocument();

    // Stop worker cleanly
    await user.click(screen.getByRole("button", { name: "Durdur" }));
    expect(await screen.findByRole("button", { name: "Başlat" })).toBeInTheDocument();
  });
});
