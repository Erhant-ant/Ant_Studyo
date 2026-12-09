import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { BRAND } from "../../config/brand";
import { computeTextMetrics } from "../../core/textMetrics";
import { normalizeTurkishForSearch } from "../../core/turkishLocale";
import { evaluateIntegrityDeterministicClient } from "../../features/integrity-guard/deterministicIntegrityGuard";
import {
  type AcademicReviewInput,
  AcademicReviewInputSchema,
  type AcademicReviewResult,
  AcademicReviewResultSchema,
  type AddDictionaryTermInput,
  AddDictionaryTermInputSchema,
  type AddIgnoredRuleInput,
  AddIgnoredRuleInputSchema,
  type AiDetectionInput,
  AiDetectionInputSchema,
  type AiDetectionResult,
  AiDetectionResultSchema,
  type AiJobEvent,
  AiJobEventSchema,
  type AiPerformanceProfile,
  AiPerformanceProfileSchema,
  type AiProbeInput,
  AiProbeInputSchema,
  type AiProbeResult,
  AiProbeResultSchema,
  type AiRuntimeStatus,
  AiRuntimeStatusSchema,
  type AiUnloadResult,
  AiUnloadResultSchema,
  AnalysisRunListSchema,
  type AnalysisRunRecord,
  type AppDiagnostics,
  AppDiagnosticsSchema,
  type CreateDocumentInput,
  CreateDocumentInputSchema,
  DocumentListSchema,
  type DocumentSummary,
  DocumentSummarySchema,
  type DocumentVersion,
  DocumentVersionListSchema,
  DocumentVersionSchema,
  type IgnoredRuleEntry,
  IgnoredRuleEntrySchema,
  IgnoredRuleListSchema,
  type LocalSimilarityInput,
  LocalSimilarityInputSchema,
  type LocalSimilarityMatch,
  type LocalSimilarityResult,
  LocalSimilarityResultSchema,
  type PersonalDictionaryEntry,
  PersonalDictionaryEntrySchema,
  PersonalDictionaryListSchema,
  ReferenceListSchema,
  type ReferenceRecord,
  ReferenceRecordSchema,
  type SaveVersionInput,
  SaveVersionInputSchema,
  type TextMetrics,
  TextMetricsSchema,
  type UpdateDocumentInput,
  UpdateDocumentInputSchema,
  type UpsertReferenceInput,
  UpsertReferenceInputSchema,
  type VerifyDoiInput,
  VerifyDoiInputSchema,
  type VerifyDoiResult,
  VerifyDoiResultSchema,
  type VerifyIntegrityInput,
  VerifyIntegrityInputSchema,
  type VerifyIntegrityResponse,
  VerifyIntegrityResponseSchema,
  type WordSynonymsInput,
  WordSynonymsInputSchema,
  type WordSynonymsResult,
  WordSynonymsResultSchema,
} from "./schemas";

export interface WorkspaceClient {
  isDesktopRuntime(): boolean;
  getAppDiagnostics(): Promise<AppDiagnostics>;
  listDocuments(): Promise<DocumentSummary[]>;
  createDocument(input: CreateDocumentInput): Promise<DocumentSummary>;
  updateDocument(input: UpdateDocumentInput): Promise<DocumentSummary>;
  searchDocuments(query: string): Promise<DocumentSummary[]>;
  deleteDocument(id: string): Promise<boolean>;
  saveDocumentVersion(input: SaveVersionInput): Promise<DocumentVersion>;
  listDocumentVersions(documentId: string): Promise<DocumentVersion[]>;
  restoreDocumentVersion(documentId: string, versionId: string): Promise<DocumentSummary>;
  analyzeTextMetrics(text: string): Promise<TextMetrics>;
  getAiRuntimeStatus(startIfStopped?: boolean): Promise<AiRuntimeStatus>;
  setAiPerformanceProfile(profile: AiPerformanceProfile): Promise<AiPerformanceProfile>;
  startAiWorker(): Promise<AiRuntimeStatus>;
  stopAiWorker(): Promise<boolean>;
  runAiModelProbe(input: AiProbeInput): Promise<AiProbeResult>;
  runAiDetection(input: AiDetectionInput): Promise<AiDetectionResult>;
  listAnalysisRuns(documentId: string): Promise<AnalysisRunRecord[]>;
  listPersonalDictionary(): Promise<PersonalDictionaryEntry[]>;
  addPersonalDictionaryTerm(input: AddDictionaryTermInput): Promise<PersonalDictionaryEntry>;
  removePersonalDictionaryTerm(id: string): Promise<boolean>;
  listIgnoredRules(documentId: string): Promise<IgnoredRuleEntry[]>;
  addIgnoredRule(input: AddIgnoredRuleInput): Promise<IgnoredRuleEntry>;
  removeIgnoredRule(id: string): Promise<boolean>;
  runAcademicReview(input: AcademicReviewInput): Promise<AcademicReviewResult>;
  runWordSynonyms(input: WordSynonymsInput): Promise<WordSynonymsResult>;
  verifyScientificIntegrity(input: VerifyIntegrityInput): Promise<VerifyIntegrityResponse>;
  listReferences(): Promise<ReferenceRecord[]>;
  upsertReferencesBatch(items: UpsertReferenceInput[]): Promise<ReferenceRecord[]>;
  deleteReference(id: string): Promise<boolean>;
  runLocalSimilarity(input: LocalSimilarityInput): Promise<LocalSimilarityResult>;
  verifyDoiMetadata(input: VerifyDoiInput): Promise<VerifyDoiResult>;
  cancelAiJob(jobId?: string): Promise<boolean>;
  unloadAiModels(includeOllama?: boolean): Promise<AiUnloadResult>;
  onAiJobEvent(listener: (event: AiJobEvent) => void): Promise<() => void>;
}

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function makeUuid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

class TauriWorkspaceClient implements WorkspaceClient {
  isDesktopRuntime(): boolean {
    return true;
  }

  async getAppDiagnostics(): Promise<AppDiagnostics> {
    const raw = await invoke<unknown>("get_app_diagnostics");
    return AppDiagnosticsSchema.parse(raw);
  }

  async listDocuments(): Promise<DocumentSummary[]> {
    const raw = await invoke<unknown>("list_documents");
    return DocumentListSchema.parse(raw);
  }

  async createDocument(input: CreateDocumentInput): Promise<DocumentSummary> {
    const validated = CreateDocumentInputSchema.parse(input);
    const raw = await invoke<unknown>("create_document", { input: validated });
    return DocumentSummarySchema.parse(raw);
  }

  async updateDocument(input: UpdateDocumentInput): Promise<DocumentSummary> {
    const validated = UpdateDocumentInputSchema.parse(input);
    const raw = await invoke<unknown>("update_document", { input: validated });
    return DocumentSummarySchema.parse(raw);
  }

  async searchDocuments(query: string): Promise<DocumentSummary[]> {
    const raw = await invoke<unknown>("search_documents", { query });
    return DocumentListSchema.parse(raw);
  }

  async deleteDocument(id: string): Promise<boolean> {
    const raw = await invoke<unknown>("delete_document", { id });
    return Boolean(raw);
  }

  async saveDocumentVersion(input: SaveVersionInput): Promise<DocumentVersion> {
    const validated = SaveVersionInputSchema.parse(input);
    const raw = await invoke<unknown>("save_document_version", { input: validated });
    return DocumentVersionSchema.parse(raw);
  }

  async listDocumentVersions(documentId: string): Promise<DocumentVersion[]> {
    const raw = await invoke<unknown>("list_document_versions", { documentId });
    return DocumentVersionListSchema.parse(raw);
  }

  async restoreDocumentVersion(documentId: string, versionId: string): Promise<DocumentSummary> {
    const raw = await invoke<unknown>("restore_document_version", { documentId, versionId });
    return DocumentSummarySchema.parse(raw);
  }

  async analyzeTextMetrics(text: string): Promise<TextMetrics> {
    const raw = await invoke<unknown>("analyze_text_metrics", { text });
    return TextMetricsSchema.parse(raw);
  }

  async getAiRuntimeStatus(startIfStopped = false): Promise<AiRuntimeStatus> {
    const raw = await invoke<unknown>("get_ai_runtime_status", { startIfStopped });
    return AiRuntimeStatusSchema.parse(raw);
  }

  async setAiPerformanceProfile(profile: AiPerformanceProfile): Promise<AiPerformanceProfile> {
    const validated = AiPerformanceProfileSchema.parse(profile);
    const raw = await invoke<unknown>("set_ai_performance_profile", { profile: validated });
    return AiPerformanceProfileSchema.parse(raw);
  }

  async startAiWorker(): Promise<AiRuntimeStatus> {
    const raw = await invoke<unknown>("start_ai_worker");
    return AiRuntimeStatusSchema.parse(raw);
  }

  async stopAiWorker(): Promise<boolean> {
    const raw = await invoke<unknown>("stop_ai_worker");
    return Boolean(raw);
  }

  async runAiModelProbe(input: AiProbeInput): Promise<AiProbeResult> {
    const validated = AiProbeInputSchema.parse(input);
    const raw = await invoke<unknown>("run_ai_model_probe", { input: validated });
    return AiProbeResultSchema.parse(raw);
  }

  async runAiDetection(input: AiDetectionInput): Promise<AiDetectionResult> {
    const validated = AiDetectionInputSchema.parse(input);
    const raw = await invoke<unknown>("run_ai_detection", { input: validated });
    return AiDetectionResultSchema.parse(raw);
  }

  async listAnalysisRuns(documentId: string): Promise<AnalysisRunRecord[]> {
    const raw = await invoke<unknown>("list_analysis_runs", { documentId });
    return AnalysisRunListSchema.parse(raw);
  }

  async listPersonalDictionary(): Promise<PersonalDictionaryEntry[]> {
    const raw = await invoke<unknown>("list_personal_dictionary");
    return PersonalDictionaryListSchema.parse(raw);
  }

  async addPersonalDictionaryTerm(input: AddDictionaryTermInput): Promise<PersonalDictionaryEntry> {
    const validated = AddDictionaryTermInputSchema.parse(input);
    const raw = await invoke<unknown>("add_personal_dictionary_term", { input: validated });
    return PersonalDictionaryEntrySchema.parse(raw);
  }

  async removePersonalDictionaryTerm(id: string): Promise<boolean> {
    const raw = await invoke<unknown>("remove_personal_dictionary_term", { id });
    return Boolean(raw);
  }

  async listIgnoredRules(documentId: string): Promise<IgnoredRuleEntry[]> {
    const raw = await invoke<unknown>("list_ignored_rules", { documentId });
    return IgnoredRuleListSchema.parse(raw);
  }

  async addIgnoredRule(input: AddIgnoredRuleInput): Promise<IgnoredRuleEntry> {
    const validated = AddIgnoredRuleInputSchema.parse(input);
    const raw = await invoke<unknown>("add_ignored_rule", { input: validated });
    return IgnoredRuleEntrySchema.parse(raw);
  }

  async removeIgnoredRule(id: string): Promise<boolean> {
    const raw = await invoke<unknown>("remove_ignored_rule", { id });
    return Boolean(raw);
  }

  async runAcademicReview(input: AcademicReviewInput): Promise<AcademicReviewResult> {
    const validated = AcademicReviewInputSchema.parse(input);
    const raw = await invoke<unknown>("run_academic_review", { input: validated });
    return AcademicReviewResultSchema.parse(raw);
  }

  async runWordSynonyms(input: WordSynonymsInput): Promise<WordSynonymsResult> {
    const validated = WordSynonymsInputSchema.parse(input);
    const raw = await invoke<unknown>("run_word_synonyms", { input: validated });
    return WordSynonymsResultSchema.parse(raw);
  }

  async verifyScientificIntegrity(input: VerifyIntegrityInput): Promise<VerifyIntegrityResponse> {
    const validated = VerifyIntegrityInputSchema.parse(input);
    const raw = await invoke<unknown>("verify_scientific_integrity", { input: validated });
    return VerifyIntegrityResponseSchema.parse(raw);
  }

  async listReferences(): Promise<ReferenceRecord[]> {
    const raw = await invoke<unknown>("list_references");
    return ReferenceListSchema.parse(raw);
  }

  async upsertReferencesBatch(items: UpsertReferenceInput[]): Promise<ReferenceRecord[]> {
    const validated = items.map((item) => UpsertReferenceInputSchema.parse(item));
    const raw = await invoke<unknown>("upsert_references_batch", { items: validated });
    return ReferenceListSchema.parse(raw);
  }

  async deleteReference(id: string): Promise<boolean> {
    const raw = await invoke<unknown>("delete_reference", { id });
    return Boolean(raw);
  }

  async runLocalSimilarity(input: LocalSimilarityInput): Promise<LocalSimilarityResult> {
    const validated = LocalSimilarityInputSchema.parse(input);
    const raw = await invoke<unknown>("run_local_similarity", { input: validated });
    return LocalSimilarityResultSchema.parse(raw);
  }

  async verifyDoiMetadata(input: VerifyDoiInput): Promise<VerifyDoiResult> {
    const validated = VerifyDoiInputSchema.parse(input);
    const raw = await invoke<unknown>("verify_doi_metadata", { input: validated });
    return VerifyDoiResultSchema.parse(raw);
  }

  async cancelAiJob(jobId?: string): Promise<boolean> {
    const raw = await invoke<unknown>("cancel_ai_job", { jobId: jobId ?? null });
    return Boolean(raw);
  }

  async unloadAiModels(includeOllama = true): Promise<AiUnloadResult> {
    const raw = await invoke<unknown>("unload_ai_models", { includeOllama });
    return AiUnloadResultSchema.parse(raw);
  }

  async onAiJobEvent(listener: (event: AiJobEvent) => void): Promise<() => void> {
    const unlisten = await listen<unknown>("ai://job-event", (ev) => {
      const parsed = AiJobEventSchema.safeParse(ev.payload);
      if (parsed.success) {
        listener(parsed.data);
      }
    });
    return unlisten;
  }
}

export class BrowserPreviewWorkspaceClient implements WorkspaceClient {
  private docs: DocumentSummary[] = [];
  private versions = new Map<string, DocumentVersion[]>();
  private dictionary: PersonalDictionaryEntry[] = [];
  private ignoredRules = new Map<string, IgnoredRuleEntry[]>();
  private references: ReferenceRecord[] = [];
  private aiProfile: AiPerformanceProfile = "balanced";

  isDesktopRuntime(): boolean {
    return false;
  }

  async getAppDiagnostics(): Promise<AppDiagnostics> {
    return AppDiagnosticsSchema.parse({
      appName: BRAND.name,
      appVersion: BRAND.version,
      phase: "Phase 10 — Optimization, ONNX Comparison & Security Audit",
      runtime: "browser-preview",
      platform: "web",
      arch: "browser",
      database: {
        ready: true,
        sqliteVersion: "in-memory-preview",
        fts5Enabled: true,
        schemaVersion: 4,
        documentCount: this.docs.length,
      },
      security: {
        localOnly: true,
        telemetryEnabled: false,
        cloudUploadsAllowed: false,
        ollamaEndpoint: BRAND.ollamaLoopbackUrl,
        trustRemoteCode: false,
      },
    });
  }

  async listDocuments(): Promise<DocumentSummary[]> {
    return DocumentListSchema.parse([...this.docs]);
  }

  async createDocument(input: CreateDocumentInput): Promise<DocumentSummary> {
    const validated = CreateDocumentInputSchema.parse(input);
    const metrics = computeTextMetrics(validated.contentText);
    const now = new Date().toISOString();
    const record: DocumentSummary = DocumentSummarySchema.parse({
      id: makeUuid(),
      title: validated.title,
      language: validated.language,
      profile: validated.profile,
      contentText: validated.contentText,
      contentHtml: validated.contentHtml,
      wordCount: metrics.words,
      createdAt: now,
      updatedAt: now,
    });
    this.docs = [record, ...this.docs];
    return record;
  }

  async updateDocument(input: UpdateDocumentInput): Promise<DocumentSummary> {
    const validated = UpdateDocumentInputSchema.parse(input);
    const existing = this.docs.find((d) => d.id === validated.id);
    if (!existing) {
      throw new Error(`Document not found: ${validated.id}`);
    }
    const metrics = computeTextMetrics(validated.contentText);
    const updated: DocumentSummary = DocumentSummarySchema.parse({
      ...existing,
      title: validated.title,
      language: validated.language,
      profile: validated.profile,
      contentText: validated.contentText,
      contentHtml: validated.contentHtml,
      wordCount: metrics.words,
      updatedAt: new Date().toISOString(),
    });
    this.docs = [updated, ...this.docs.filter((d) => d.id !== validated.id)];
    return updated;
  }

  async searchDocuments(query: string): Promise<DocumentSummary[]> {
    const needle = normalizeTurkishForSearch(query);
    if (!needle) {
      return this.listDocuments();
    }
    const tokens = needle.split(/\s+/).filter(Boolean);
    const hits = this.docs.filter((doc) => {
      const haystack = normalizeTurkishForSearch(`${doc.title} ${doc.contentText}`);
      return tokens.every((token) => haystack.includes(token));
    });
    return DocumentListSchema.parse(hits);
  }

  async deleteDocument(id: string): Promise<boolean> {
    const before = this.docs.length;
    this.docs = this.docs.filter((doc) => doc.id !== id);
    this.versions.delete(id);
    return this.docs.length < before;
  }

  async saveDocumentVersion(input: SaveVersionInput): Promise<DocumentVersion> {
    const validated = SaveVersionInputSchema.parse(input);
    const exists = this.docs.some((d) => d.id === validated.documentId);
    if (!exists) {
      throw new Error(`Document not found: ${validated.documentId}`);
    }
    const metrics = computeTextMetrics(validated.contentText);
    const version = DocumentVersionSchema.parse({
      id: makeUuid(),
      documentId: validated.documentId,
      contentText: validated.contentText,
      contentHtml: validated.contentHtml,
      wordCount: metrics.words,
      triggerReason: validated.triggerReason,
      createdAt: new Date().toISOString(),
    });
    const list = this.versions.get(validated.documentId) ?? [];
    this.versions.set(validated.documentId, [version, ...list].slice(0, 100));
    return version;
  }

  async listDocumentVersions(documentId: string): Promise<DocumentVersion[]> {
    return DocumentVersionListSchema.parse(this.versions.get(documentId) ?? []);
  }

  async restoreDocumentVersion(documentId: string, versionId: string): Promise<DocumentSummary> {
    const current = this.docs.find((d) => d.id === documentId);
    if (!current) {
      throw new Error(`Document not found: ${documentId}`);
    }
    const list = this.versions.get(documentId) ?? [];
    const target = list.find((v) => v.id === versionId);
    if (!target) {
      throw new Error(`Version not found: ${versionId}`);
    }

    await this.saveDocumentVersion({
      documentId,
      contentText: current.contentText,
      contentHtml: current.contentHtml,
      triggerReason: "before_restore",
    });

    return this.updateDocument({
      id: current.id,
      title: current.title,
      language: current.language,
      profile: current.profile,
      contentText: target.contentText,
      contentHtml: target.contentHtml,
    });
  }

  async analyzeTextMetrics(text: string): Promise<TextMetrics> {
    return TextMetricsSchema.parse(computeTextMetrics(text));
  }

  async getAiRuntimeStatus(_startIfStopped = false): Promise<AiRuntimeStatus> {
    return AiRuntimeStatusSchema.parse({
      pythonAvailable: false,
      workerRunning: false,
      workerPid: null,
      pythonVersion: null,
      profile: this.aiProfile,
      ramRssMb: 0,
      activeJobId: null,
      offlineEnforced: true,
      trustRemoteCode: false,
      models: [],
      ollama: {
        endpoint: BRAND.ollamaLoopbackUrl,
        reachable: false,
        defaultModel: "qwen3.5:4b",
        defaultModelAvailable: false,
        installedModels: [],
        blockedModels: [],
        error: null,
      },
      error: null,
    });
  }

  async setAiPerformanceProfile(profile: AiPerformanceProfile): Promise<AiPerformanceProfile> {
    this.aiProfile = AiPerformanceProfileSchema.parse(profile);
    return this.aiProfile;
  }

  async startAiWorker(): Promise<AiRuntimeStatus> {
    return this.getAiRuntimeStatus(false);
  }

  async stopAiWorker(): Promise<boolean> {
    return false;
  }

  async runAiModelProbe(_input: AiProbeInput): Promise<AiProbeResult> {
    throw new Error(
      "Local Python/Ollama inference requires the native Tauri desktop runtime (zero mock results).",
    );
  }

  async runAiDetection(_input: AiDetectionInput): Promise<AiDetectionResult> {
    throw new Error(
      "Local AI detector pipeline requires the native Tauri desktop runtime (zero mock scores).",
    );
  }

  async listAnalysisRuns(_documentId: string): Promise<AnalysisRunRecord[]> {
    return [];
  }

  async listPersonalDictionary(): Promise<PersonalDictionaryEntry[]> {
    return PersonalDictionaryListSchema.parse([...this.dictionary]);
  }

  async addPersonalDictionaryTerm(input: AddDictionaryTermInput): Promise<PersonalDictionaryEntry> {
    const validated = AddDictionaryTermInputSchema.parse(input);
    const existing = this.dictionary.find(
      (entry) => entry.term === validated.term && entry.language === validated.language,
    );
    if (existing) return existing;
    const entry = PersonalDictionaryEntrySchema.parse({
      id: makeUuid(),
      term: validated.term,
      language: validated.language,
      discipline: validated.discipline || "general",
      createdAt: new Date().toISOString(),
    });
    this.dictionary = [entry, ...this.dictionary];
    return entry;
  }

  async removePersonalDictionaryTerm(id: string): Promise<boolean> {
    const before = this.dictionary.length;
    this.dictionary = this.dictionary.filter((item) => item.id !== id);
    return this.dictionary.length < before;
  }

  async listIgnoredRules(documentId: string): Promise<IgnoredRuleEntry[]> {
    return IgnoredRuleListSchema.parse(this.ignoredRules.get(documentId) ?? []);
  }

  async addIgnoredRule(input: AddIgnoredRuleInput): Promise<IgnoredRuleEntry> {
    const validated = AddIgnoredRuleInputSchema.parse(input);
    const list = this.ignoredRules.get(validated.documentId) ?? [];
    const existing = list.find(
      (r) => r.ruleCode === validated.ruleCode && r.spanHash === validated.spanHash,
    );
    if (existing) return existing;
    const entry = IgnoredRuleEntrySchema.parse({
      id: makeUuid(),
      documentId: validated.documentId,
      ruleCode: validated.ruleCode,
      spanHash: validated.spanHash,
      createdAt: new Date().toISOString(),
    });
    this.ignoredRules.set(validated.documentId, [entry, ...list]);
    return entry;
  }

  async removeIgnoredRule(id: string): Promise<boolean> {
    for (const [docId, list] of this.ignoredRules.entries()) {
      const next = list.filter((item) => item.id !== id);
      if (next.length < list.length) {
        this.ignoredRules.set(docId, next);
        return true;
      }
    }
    return false;
  }

  async runAcademicReview(_input: AcademicReviewInput): Promise<AcademicReviewResult> {
    throw new Error(
      "Local Qwen3.5 academic review requires the native Tauri desktop runtime (zero mock suggestions).",
    );
  }

  async runWordSynonyms(_input: WordSynonymsInput): Promise<WordSynonymsResult> {
    throw new Error(
      "Local Qwen3.5 contextual word recommender requires the native Tauri desktop runtime (zero mock synonyms).",
    );
  }

  async verifyScientificIntegrity(input: VerifyIntegrityInput): Promise<VerifyIntegrityResponse> {
    const validated = VerifyIntegrityInputSchema.parse(input);
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const det = evaluateIntegrityDeterministicClient({
      original: validated.original,
      suggested: validated.suggested,
      language: validated.language,
      sourceText: validated.sourceText ?? null,
    });
    const elapsed = Math.max(
      0,
      Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0),
    );
    return VerifyIntegrityResponseSchema.parse({
      engine: "ant-scientific-integrity-guard-deterministic-preview",
      language: validated.language,
      original: validated.original,
      suggested: validated.suggested,
      duration_ms: elapsed,
      minilm_duration_ms: null,
      ram_rss_mb: 0,
      ...det,
    });
  }

  async listReferences(): Promise<ReferenceRecord[]> {
    return ReferenceListSchema.parse([...this.references]);
  }

  async upsertReferencesBatch(items: UpsertReferenceInput[]): Promise<ReferenceRecord[]> {
    const now = new Date().toISOString();
    const out: ReferenceRecord[] = [];
    for (const raw of items.slice(0, 500)) {
      const validated = UpsertReferenceInputSchema.parse(raw);
      const existingIdx = this.references.findIndex((r) =>
        validated.doi
          ? r.doi.toLowerCase() === validated.doi.toLowerCase()
          : r.citekey === validated.citekey &&
            r.year === validated.year &&
            r.title === validated.title,
      );
      if (existingIdx >= 0) {
        const existing = this.references[existingIdx];
        if (existing) {
          const updated = ReferenceRecordSchema.parse({
            ...existing,
            title: validated.title,
            authorsJson: validated.authorsJson,
            year: validated.year,
            venue: validated.venue,
            doi: validated.doi,
            cslJson: validated.cslJson,
            sourceFormat: validated.sourceFormat,
          });
          this.references[existingIdx] = updated;
          out.push(updated);
        }
      } else {
        const created = ReferenceRecordSchema.parse({
          id: makeUuid(),
          citekey: validated.citekey,
          title: validated.title,
          authorsJson: validated.authorsJson,
          year: validated.year,
          venue: validated.venue,
          doi: validated.doi,
          cslJson: validated.cslJson,
          sourceFormat: validated.sourceFormat,
          verifiedStatus: "unverified",
          createdAt: now,
        });
        this.references = [created, ...this.references];
        out.push(created);
      }
    }
    return ReferenceListSchema.parse(out);
  }

  async deleteReference(id: string): Promise<boolean> {
    const before = this.references.length;
    this.references = this.references.filter((r) => r.id !== id);
    return this.references.length < before;
  }

  async runLocalSimilarity(input: LocalSimilarityInput): Promise<LocalSimilarityResult> {
    const validated = LocalSimilarityInputSchema.parse(input);
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();

    const stripBib = (txt: string) => {
      const lines = txt.split("\n");
      const kept: string[] = [];
      for (const line of lines) {
        if (/^(?:kaynakça|kaynaklar|references|bibliography)\s*$/iu.test(line.trim())) break;
        kept.push(line);
      }
      return kept.join("\n");
    };

    const wordNgrams = (txt: string): Set<string> => {
      const tokens = normalizeTurkishForSearch(txt)
        .split(/[^a-zçğıöşü0-9]+/u)
        .filter(Boolean);
      if (tokens.length < 4) return tokens.length > 0 ? new Set([tokens.join(" ")]) : new Set();
      const set = new Set<string>();
      for (let i = 0; i <= tokens.length - 4; i += 1) {
        set.add(tokens.slice(i, i + 4).join(" "));
      }
      return set;
    };

    const jaccard = (a: Set<string>, b: Set<string>): number => {
      if (a.size === 0 || b.size === 0) return 0;
      let inter = 0;
      for (const item of a) {
        if (b.has(item)) inter += 1;
      }
      if (inter === 0) return 0;
      return Number((inter / (a.size + b.size - inter)).toFixed(4));
    };

    const extractParas = (txt: string) => {
      const body = stripBib(txt);
      const rawParts = body.split(/\n\s*\n+/u);
      const paras: Array<{
        index: number;
        text: string;
        start: number;
        end: number;
        ngrams: Set<string>;
        isDirectQuote: boolean;
        hasCitation: boolean;
      }> = [];
      let cursor = 0;
      for (const raw of rawParts) {
        const cleaned = raw.trim();
        if (!cleaned) continue;
        const found = body.indexOf(cleaned, cursor);
        const start = found >= 0 ? found : cursor;
        cursor = start + cleaned.length;
        const wc = cleaned.split(/\s+/u).filter(Boolean).length;
        if (wc < 8) continue;
        const quotes = cleaned.match(/("[^"\n]{20,}"|“[^”\n]{20,}”)/gu) ?? [];
        const quoteLen = quotes.reduce((acc, q) => acc + q.length, 0);
        const isDirectQuote =
          quotes.length > 0 &&
          (quoteLen / cleaned.length >= 0.45 || (quotes[0]?.length ?? 0) >= 40);
        const hasCitation = /\([^()]{2,90}\b(?:19|20)\d{2}[a-z]?[^()]*\)/u.test(cleaned);
        paras.push({
          index: paras.length,
          text: cleaned,
          start,
          end: start + cleaned.length,
          ngrams: wordNgrams(cleaned),
          isDirectQuote,
          hasCitation,
        });
      }
      return paras;
    };

    const activeParas = extractParas(validated.activeText);
    const corpusDocs =
      validated.corpusDocuments && validated.corpusDocuments.length > 0
        ? validated.corpusDocuments
        : this.docs
            .filter((d) => d.id !== validated.activeDocumentId && d.contentText.trim().length > 0)
            .map((d) => ({ id: d.id, title: d.title, text: d.contentText }));

    const corpusParas = corpusDocs.flatMap((doc) =>
      extractParas(doc.text).map((p) => ({ ...p, docId: doc.id, docTitle: doc.title })),
    );

    const matches: LocalSimilarityMatch[] = [];
    for (let i = 0; i < activeParas.length; i += 1) {
      const a = activeParas[i];
      if (!a) continue;
      for (let j = i + 1; j < activeParas.length; j += 1) {
        const b = activeParas[j];
        if (!b) continue;
        const lex = jaccard(a.ngrams, b.ngrams);
        if (lex >= 0.45) {
          matches.push({
            id: `self-${i}-${j}`,
            scope: "self_duplicate",
            match_type: "duplicate_paragraph",
            source_paragraph_index: i,
            source_start_char: a.start,
            source_end_char: a.end,
            source_excerpt: a.text.slice(0, 220),
            target_document_id: null,
            target_document_title: validated.activeTitle ?? "Active Draft",
            target_paragraph_index: j,
            target_excerpt: b.text.slice(0, 220),
            semantic_similarity: null,
            lexical_overlap: lex,
            is_direct_quote: a.isDirectQuote,
            has_citation: a.hasCitation,
          });
        }
      }
      for (const target of corpusParas) {
        const lex = jaccard(a.ngrams, target.ngrams);
        if (lex >= 0.45) {
          matches.push({
            id: `lib-${i}-${target.docId}-${target.index}`,
            scope: "local_library",
            match_type: a.isDirectQuote
              ? "direct_quote_overlap"
              : lex >= 0.5 && !a.hasCitation
                ? "uncited_high_similarity"
                : "semantic_overlap",
            source_paragraph_index: i,
            source_start_char: a.start,
            source_end_char: a.end,
            source_excerpt: a.text.slice(0, 220),
            target_document_id: target.docId,
            target_document_title: target.docTitle,
            target_paragraph_index: target.index,
            target_excerpt: target.text.slice(0, 220),
            semantic_similarity: null,
            lexical_overlap: lex,
            is_direct_quote: a.isDirectQuote,
            has_citation: a.hasCitation,
          });
        }
      }
    }

    matches.sort((a, b) => b.lexical_overlap - a.lexical_overlap);
    const elapsed = Math.max(
      0,
      Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0),
    );
    return LocalSimilarityResultSchema.parse({
      engine: "ant-local-similarity-lexical-preview",
      minilm_used: false,
      active_paragraphs: activeParas.length,
      corpus_documents_scanned: corpusDocs.length,
      corpus_paragraphs_scanned: corpusParas.length,
      direct_quote_paragraphs: activeParas.filter((p) => p.isDirectQuote).length,
      matches: matches.slice(0, 40),
      duration_ms: elapsed,
      ram_rss_mb: 0,
      scope_notice:
        "Local similarity only compares paragraphs inside this manuscript and your local document library; it is not a global plagiarism database.",
    });
  }

  async verifyDoiMetadata(input: VerifyDoiInput): Promise<VerifyDoiResult> {
    const validated = VerifyDoiInputSchema.parse(input);
    if (!validated.explicitUserConsent) {
      throw new Error("Opt-in DOI lookup blocked: explicitUserConsent must be true.");
    }
    throw new Error(
      "Opt-in Crossref/OpenAlex DOI metadata lookup requires the native Tauri desktop runtime (zero mock responses).",
    );
  }

  async cancelAiJob(_jobId?: string): Promise<boolean> {
    return false;
  }

  async unloadAiModels(_includeOllama = true): Promise<AiUnloadResult> {
    return AiUnloadResultSchema.parse({
      unloadedHfModels: [],
      ollamaUnloaded: false,
      ramAfterMb: 0,
      ramFreedMb: 0,
    });
  }

  async onAiJobEvent(_listener: (event: AiJobEvent) => void): Promise<() => void> {
    return () => {};
  }
}

export function createWorkspaceClient(): WorkspaceClient {
  return isTauriDesktop() ? new TauriWorkspaceClient() : new BrowserPreviewWorkspaceClient();
}
