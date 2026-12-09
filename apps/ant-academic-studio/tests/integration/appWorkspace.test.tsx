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

  it("renders GPTZero-style AI Detection tab with ProseMirror decorations, filters, disagreement, and version compare", async () => {
    const user = userEvent.setup();
    const desktopClient = new BrowserPreviewWorkspaceClient();
    desktopClient.isDesktopRuntime = () => true;

    const p1 =
      "İstanbul Üniversitesi eğitim fakültesinde yürütülen bu nicel araştırmada örneklem büyüklüğü belirlenmiştir.";
    const p2 = "Bu çalışma çeşitli bağlamlarda kapsamlı ve bütünsel bir perspektif sunmaktadır.";
    const fullText = `${p1}\n\n${p2}`;

    const mockResult = {
      engine: "ant-ai-detector-v1",
      detected_language: "tr" as const,
      models_used: ["berturk", "xlmr"],
      model_versions: { berturk: "v2", xlmr: "v1" },
      norm_v2_mode: "canonical_turkish_unicode_compat",
      norm_v2_upstream_verified: false,
      calibration_status: "uncalibrated_heuristic_temperature" as const,
      duration_ms: 1450,
      ram_rss_mb: 980,
      document_classification: {
        label: "uncertain" as const,
        confidence_band: "none" as const,
        calibration_status: "uncalibrated_heuristic_temperature" as const,
        low_context_warning: false,
        disagreement_detected: true,
        mixed_derivation: null,
        signal_scores: { human_signal: null, ai_signal: null, mixed_signal: null },
        detector_summaries: [
          {
            model_key: "berturk" as const,
            segments_evaluated: 2,
            mean_raw_ai_prob: 0.04,
            mean_scaled_ai_prob: 0.09,
            verdict_counts: { human: 2, ai: 0, uncertain: 0 },
          },
          {
            model_key: "xlmr" as const,
            segments_evaluated: 2,
            mean_raw_ai_prob: 0.98,
            mean_scaled_ai_prob: 0.95,
            verdict_counts: { human: 0, ai: 2, uncertain: 0 },
          },
        ],
      },
      segment_distribution: {
        total_segments: 2,
        analyzed_segments: 2,
        excluded_segments: 0,
        insufficient_segments: 0,
        qualified_words: 160,
        excluded_words: 0,
        human_aligned_words: 80,
        ai_aligned_words: 0,
        mixed_or_uncertain_words: 80,
        unscored_or_excluded_words: 0,
        human_aligned_pct: 50,
        ai_aligned_pct: 0,
        mixed_or_uncertain_pct: 50,
        unscored_or_excluded_pct: 0,
      },
      segments: [
        {
          index: 0,
          text: p1,
          start_char: 0,
          end_char: p1.length,
          word_count: 80,
          language: "tr" as const,
          excluded: false,
          exclusion_reason: null,
          window_count: 1,
          label: "human" as const,
          confidence_band: "moderate" as const,
          signal_strength: 0.72,
          disagreement: false,
          disagreement_delta: 0.12,
          short_segment_warning: false,
          detector_votes: [],
          sentences: [
            {
              index: 0,
              text: p1,
              start_char: 0,
              end_char: p1.length,
              word_count: 80,
              label: "human" as const,
              confidence_band: "moderate" as const,
              signal_strength: 0.72,
              disagreement: false,
              disagreement_delta: 0.12,
              lower_reliability: true as const,
              detector_votes: [],
            },
          ],
        },
        {
          index: 1,
          text: p2,
          start_char: p1.length + 2,
          end_char: fullText.length,
          word_count: 80,
          language: "tr" as const,
          excluded: false,
          exclusion_reason: null,
          window_count: 1,
          label: "uncertain" as const,
          confidence_band: "none" as const,
          signal_strength: 0,
          disagreement: true,
          disagreement_delta: 0.86,
          short_segment_warning: false,
          detector_votes: [],
          sentences: [],
        },
      ],
      warnings: ["not_authorship_proof", "uncalibrated_pre_phase11", "model_disagreement"],
    };

    const createdDoc = await desktopClient.createDocument({
      title: "AI Analiz Test Belgesi",
      language: "tr-TR",
      profile: "article",
      contentText: fullText,
      contentHtml: `<p>${p1}</p><p>${p2}</p>`,
    });

    desktopClient.runAiDetection = async () => mockResult;
    desktopClient.listAnalysisRuns = async () => [
      {
        id: "prev-run-1",
        documentId: createdDoc.id,
        engine: "ant-ai-detector-v1",
        modelVersionsJson: "{}",
        calibrationState: "uncalibrated_heuristic_temperature",
        resultJson: JSON.stringify({
          ...mockResult,
          segment_distribution: {
            ...mockResult.segment_distribution,
            human_aligned_pct: 25,
            ai_aligned_pct: 25,
          },
        }),
        durationMs: 1200,
        createdAt: "2026-12-09T18:00:00Z",
      },
    ];

    render(<App client={desktopClient} />);

    // Open saved document from left sidebar
    const docBtn = await screen.findByRole("button", { name: /^AI Analiz Test Belgesi/i });
    await user.click(docBtn);

    // Switch to AI Detection tab and run detection on the active document
    await user.click(screen.getByRole("tab", { name: "AI Tespiti" }));
    await user.click(await screen.findByRole("button", { name: "Metni Analiz Et" }));

    // Verify Measurement A, Measurement B, and Disagreement banner render
    expect(await screen.findByText("Ölçüm A — Belge Sınıflandırması")).toBeInTheDocument();
    expect(screen.getByText("Ölçüm B — Metin Bölümü Dağılımı")).toBeInTheDocument();
    expect(screen.getByText("Dedektörler Arası Uyuşmazlık")).toBeInTheDocument();

    // Verify ProseMirror visual decorations rendered in DOM
    await waitFor(() => {
      expect(document.querySelectorAll("[data-segment-index]").length).toBeGreaterThanOrEqual(2);
    });

    // Toggle highlights OFF -> decorations disappear
    await user.click(screen.getByRole("button", { name: "Vurgular Açık" }));
    await waitFor(() => {
      expect(document.querySelectorAll("[data-segment-index]").length).toBe(0);
    });

    // Switch to Sentence granularity -> explicit lower-reliability note appears
    await user.click(screen.getByRole("button", { name: /^Cümle$/ }));
    expect(screen.getByText(/belge analizinden daha az güvenilirdir/i)).toBeInTheDocument();

    // Compare against earlier persisted run
    const compareSelect = screen.getByLabelText("Önceki analiz kaydı");
    await user.selectOptions(compareSelect, "prev-run-1");
    expect(screen.getByText("+25.0%")).toBeInTheDocument();
  }, 15_000);

  it("supports Grammarly-style suggestions, Apply + Undo, Personal Dictionary, Ignored Rules, and local LLM review", async () => {
    const user = userEvent.setup();
    const desktopClient = new BrowserPreviewWorkspaceClient();
    desktopClient.isDesktopRuntime = () => true;

    const initialText = "Bu çalışmada herkez çok iyi sonuçlar elde etmiştir.";
    await desktopClient.createDocument({
      title: "Dil Denetimi Testi",
      language: "tr-TR",
      profile: "article",
      contentText: initialText,
      contentHtml: `<p>${initialText}</p>`,
    });

    desktopClient.runAcademicReview = async () => ({
      engine: "ant-writing-assistant-v1",
      model: "qwen3.5:4b",
      language: "tr-TR",
      profile: "article",
      json_valid: true,
      suggestions: [
        {
          id: "llm-academic_tone-0-12",
          rule_code: "llm_academic_tone",
          span_hash: "deadbeef",
          category: "academic_tone",
          original: "sonuçlar elde etmiştir",
          suggested: "bulgulara ulaşmıştır",
          start_char: initialText.indexOf("sonuçlar elde etmiştir"),
          end_char: initialText.indexOf("sonuçlar elde etmiştir") + "sonuçlar elde etmiştir".length,
          explanation: "Akademik fiil seçimi güçlendirildi.",
          validation_warning: null,
        },
      ],
      blocked_suggestions: [],
      rejected_phantom_count: 1,
      blocked_integrity_count: 0,
      duration_ms: 820,
      tokens_per_sec: 12.4,
      ram_rss_mb: 120.5,
    });

    render(<App client={desktopClient} />);

    // Open saved document -> Dil & Anlatım tab is active by default
    const docBtn = await screen.findByRole("button", { name: /^Dil Denetimi Testi/i });
    await user.click(docBtn);

    // Deterministic Turkish suggestions appear automatically with ProseMirror underlines
    expect(await screen.findByText("Yazım hatası")).toBeInTheDocument();
    expect(screen.getByText("Akademik olmayan ifade")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        document.querySelectorAll("[data-writing-suggestion-id]").length,
      ).toBeGreaterThanOrEqual(2);
    });

    // Apply first suggestion ("herkez" -> "herkes") and verify Undo banner restores it
    const applyButtons = screen.getAllByRole("button", { name: "Uygula" });
    const firstApply = applyButtons[0];
    expect(firstApply).toBeDefined();
    if (firstApply) await user.click(firstApply);

    const editorEl = screen.getByRole("textbox", { name: "Akademik Metin Editörü" });
    await waitFor(() => {
      expect(editorEl.textContent).toContain("herkes");
    });
    expect(screen.getByText(/Öneri uygulandı:/i)).toBeInTheDocument();

    // Click inline Undo button -> original text returns
    const undoBannerBtn = screen
      .getAllByRole("button", { name: "Geri Al" })
      .find((btn) => btn.textContent?.includes("Geri Al"));
    expect(undoBannerBtn).toBeDefined();
    if (undoBannerBtn) await user.click(undoBannerBtn);
    await waitFor(() => {
      expect(editorEl.textContent).toContain("herkez");
    });

    // Add "herkez" to Personal Dictionary -> spelling suggestion disappears
    await user.click(screen.getByRole("button", { name: "Sözlüğe Ekle" }));
    await waitFor(() => {
      expect(screen.queryByText("Yazım hatası")).not.toBeInTheDocument();
    });

    // Ignore "çok iyi" informal rule -> persisted in ignored_rules and hidden
    await user.click(screen.getByRole("button", { name: "Yok Say" }));
    await waitFor(() => {
      expect(screen.queryByText("Akademik olmayan ifade")).not.toBeInTheDocument();
    });

    // Trigger controlled local Qwen3.5 academic review -> verified card & phantom rejection count render
    await user.click(screen.getByRole("button", { name: "Qwen3.5 ile İncele" }));
    expect(await screen.findByText("bulgulara ulaşmıştır")).toBeInTheDocument();
    expect(screen.getByText(/hayalet öneri sayısı elendi/i)).toBeInTheDocument();
  }, 15_000);

  it("enforces Scientific Integrity Guard in Bütünlük tab, audits blocked LLM edits, and runs candidate verifier", async () => {
    const user = userEvent.setup();
    const desktopClient = new BrowserPreviewWorkspaceClient();
    desktopClient.isDesktopRuntime = () => true;

    const manuscript =
      "Yılmaz ve Kaya (2024) çalışmasında iki değişken arasında anlamlı bir ilişki bulunmuştur (r = 0,42; p < 0,05; n = 240).";
    await desktopClient.createDocument({
      title: "Bilimsel Bütünlük Testi",
      language: "tr-TR",
      profile: "article",
      contentText: manuscript,
      contentHtml: `<p>${manuscript}</p>`,
    });

    desktopClient.runAcademicReview = async () => ({
      engine: "ant-writing-assistant-v1",
      model: "qwen3.5:4b",
      language: "tr-TR",
      profile: "article",
      json_valid: true,
      suggestions: [],
      blocked_suggestions: [
        {
          id: "llm-clarity-0-60",
          rule_code: "llm_clarity",
          span_hash: "cafebabe",
          category: "clarity",
          original:
            "iki değişken arasında anlamlı bir ilişki bulunmuştur (r = 0,42; p < 0,05; n = 240)",
          suggested: "birinci değişken ikinci değişkeni etkilemektedir",
          start_char: 33,
          end_char: 115,
          explanation: "Kısaltılmış öneri",
          validation_warning:
            "Engellendi: Korelasyon/ilişki ifadesi nedensellik iddiasına dönüştürülmüş.",
          integrity: {
            status: "blocked",
            semantic_similarity: 0.71,
            minilm_used: true,
            semantic_not_standalone_proof: true,
            violations: [
              {
                code: "causality_shift",
                severity: "block",
                message: "Korelasyon/ilişki ifadesi nedensellik iddiasına dönüştürülmüş.",
                detail: null,
              },
            ],
            preserved_entities: {
              numbers_count: 3,
              statistics_count: 3,
              citations_count: 0,
              dois_urls_count: 0,
              scientific_terms_count: 0,
            },
          },
        },
      ],
      rejected_phantom_count: 0,
      blocked_integrity_count: 1,
      duration_ms: 910,
      minilm_duration_ms: 52,
      tokens_per_sec: 12.1,
      ram_rss_mb: 142.3,
    });

    render(<App client={desktopClient} />);

    // Open saved document
    const docBtn = await screen.findByRole("button", { name: /^Bilimsel Bütünlük Testi/i });
    await user.click(docBtn);

    // Run local LLM review -> blocked integrity count appears transparently
    await user.click(screen.getByRole("button", { name: "Qwen3.5 ile İncele" }));
    expect(
      await screen.findByText(/Bilimsel bütünlük ihlali nedeniyle engellenen LLM önerisi/i),
    ).toBeInTheDocument();

    // Switch to Bütünlük tab -> inspect blocked audit card + MiniLM score + protected entity counts
    await user.click(screen.getByRole("tab", { name: "Bütünlük" }));
    expect(await screen.findByText("Bilimsel Bütünlük Koruması")).toBeInTheDocument();
    expect(screen.getByText(/MiniLM Benzerlik: 0\.71/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Bu önerinin belgeye uygulanması Scientific Integrity Guard tarafından kilitlenmiştir/i,
      ),
    ).toBeInTheDocument();

    // Run Interactive Candidate Verifier on causality shift
    await user.type(
      screen.getByLabelText("Orijinal cümle veya pasaj"),
      "İki değişken arasında ilişki bulunmaktadır.",
    );
    await user.type(
      screen.getByLabelText("Önerilen değişiklik"),
      "Birinci değişken ikinci değişkeni etkilemektedir.",
    );
    await user.click(screen.getByRole("button", { name: "Bütünlüğü Doğrula" }));
    expect(
      await screen.findByText(
        /MiniLM anlamsal benzerlik tek başına kesin anlam doğrulayıcısı değildir/i,
      ),
    ).toBeInTheDocument();
  }, 15_000);

  it("supports APA 7 cross-checking, Zotero BibTeX import, phrasebank insert, opt-in DOI lock, and local similarity in Kaynaklar tab", async () => {
    const user = userEvent.setup();
    const client = new BrowserPreviewWorkspaceClient();

    const dupPara =
      "Bu çalışmada üniversite öğrencilerinin akademik yazım öz-yeterlik düzeyleri ile eleştirel düşünme becerileri arasındaki ilişki incelenmiştir (Yılmaz, 2024).";
    const manuscript = `Giriş\n\n${dupPara}\n\n${dupPara}`;

    await client.createDocument({
      title: "Kaynakça ve Benzerlik Testi",
      language: "tr-TR",
      profile: "article",
      contentText: manuscript,
      contentHtml: `<h2>Giriş</h2><p>${dupPara}</p><p>${dupPara}</p>`,
    });

    render(<App client={client} />);

    // Open saved document
    const docBtn = await screen.findByRole("button", { name: /^Kaynakça ve Benzerlik Testi/i });
    await user.click(docBtn);

    // Open Kaynaklar tab -> verify missing citation (Yılmaz, 2024)
    await user.click(screen.getByRole("tab", { name: "Kaynaklar" }));
    expect(await screen.findByText("Kaynakçada Bulunmayan Atıflar")).toBeInTheDocument();
    expect(screen.getByText("(Yılmaz, 2024)")).toBeInTheDocument();

    // Switch to Zotero & İfade sub-tab and import a BibTeX file
    await user.click(screen.getByRole("button", { name: "Zotero & İfade" }));
    const bibFile = new File(
      [
        `@article{yilmaz2024,\n  author = {Yılmaz, Ahmet},\n  title = {Akademik Yazım Öz-Yeterliği},\n  journal = {Eğitim Dergisi},\n  year = {2024},\n  doi = {10.1000/tr.2024.01}\n}`,
      ],
      "zotero-export.bib",
      { type: "application/x-bibtex" },
    );
    const refInput = screen.getByLabelText("Zotero İçe Aktar");
    await user.upload(refInput, bibFile);

    expect(await screen.findByText("Akademik Yazım Öz-Yeterliği")).toBeInTheDocument();
    // Privacy lock: DOI verify button stays disabled when opt-in checkbox is unchecked
    expect(screen.getByRole("button", { name: "DOI Doğrula" })).toBeDisabled();

    // Return to APA 7 & Yapı -> matched Zotero ref now offers 1-click "Kaynakçaya Ekle"
    await user.click(screen.getByRole("button", { name: "APA 7 & Yapı" }));
    await user.click(await screen.findByRole("button", { name: "Kaynakçaya Ekle" }));
    expect(
      await screen.findByText("Tüm metin içi atıflar kaynakça kayıtlarıyla eşleşiyor."),
    ).toBeInTheDocument();

    // Switch to Benzerlik sub-tab -> verify scope boundary notice & duplicate paragraph match
    await user.click(screen.getByRole("button", { name: "Benzerlik" }));
    expect(screen.getByText(/Küresel İntihal Taraması Değildir/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Yerel Benzerlik Tara" }));
    expect(await screen.findByText("Yinelenen Paragraf")).toBeInTheDocument();
  }, 15_000);
});
