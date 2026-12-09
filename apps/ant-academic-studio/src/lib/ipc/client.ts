import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { BRAND } from "../../config/brand";
import { computeTextMetrics } from "../../core/textMetrics";
import { normalizeTurkishForSearch } from "../../core/turkishLocale";
import {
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
  type SaveVersionInput,
  SaveVersionInputSchema,
  type TextMetrics,
  TextMetricsSchema,
  type UpdateDocumentInput,
  UpdateDocumentInputSchema,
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
  private aiProfile: AiPerformanceProfile = "balanced";

  isDesktopRuntime(): boolean {
    return false;
  }

  async getAppDiagnostics(): Promise<AppDiagnostics> {
    return AppDiagnosticsSchema.parse({
      appName: BRAND.name,
      appVersion: BRAND.version,
      phase: "Phase 5 — AI Detector Engine",
      runtime: "browser-preview",
      platform: "web",
      arch: "browser",
      database: {
        ready: true,
        sqliteVersion: "in-memory-preview",
        fts5Enabled: true,
        schemaVersion: 3,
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
