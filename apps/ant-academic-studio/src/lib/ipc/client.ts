import { invoke } from "@tauri-apps/api/core";
import { BRAND } from "../../config/brand";
import { computeTextMetrics } from "../../core/textMetrics";
import { normalizeTurkishForSearch } from "../../core/turkishLocale";
import {
  type AppDiagnostics,
  AppDiagnosticsSchema,
  type CreateDocumentInput,
  CreateDocumentInputSchema,
  DocumentListSchema,
  type DocumentSummary,
  DocumentSummarySchema,
  type TextMetrics,
  TextMetricsSchema,
} from "./schemas";

export interface WorkspaceClient {
  isDesktopRuntime(): boolean;
  getAppDiagnostics(): Promise<AppDiagnostics>;
  listDocuments(): Promise<DocumentSummary[]>;
  createDocument(input: CreateDocumentInput): Promise<DocumentSummary>;
  searchDocuments(query: string): Promise<DocumentSummary[]>;
  deleteDocument(id: string): Promise<boolean>;
  analyzeTextMetrics(text: string): Promise<TextMetrics>;
}

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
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

  async searchDocuments(query: string): Promise<DocumentSummary[]> {
    const raw = await invoke<unknown>("search_documents", { query });
    return DocumentListSchema.parse(raw);
  }

  async deleteDocument(id: string): Promise<boolean> {
    const raw = await invoke<unknown>("delete_document", { id });
    return Boolean(raw);
  }

  async analyzeTextMetrics(text: string): Promise<TextMetrics> {
    const raw = await invoke<unknown>("analyze_text_metrics", { text });
    return TextMetricsSchema.parse(raw);
  }
}

/**
 * Explicit in-memory preview adapter used only when running outside Tauri WebView2
 * (e.g., `vite preview`, Vitest, or Playwright browser checks). Never claims to be
 * native SQLite — reports `runtime: "browser-preview"` transparently.
 */
export class BrowserPreviewWorkspaceClient implements WorkspaceClient {
  private docs: DocumentSummary[] = [];

  isDesktopRuntime(): boolean {
    return false;
  }

  async getAppDiagnostics(): Promise<AppDiagnostics> {
    return AppDiagnosticsSchema.parse({
      appName: BRAND.name,
      appVersion: BRAND.version,
      phase: "Phase 1 — Foundation",
      runtime: "browser-preview",
      platform: "web",
      arch: "browser",
      database: {
        ready: true,
        sqliteVersion: "in-memory-preview",
        fts5Enabled: true,
        schemaVersion: 1,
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
      id:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `doc-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      title: validated.title,
      language: validated.language,
      profile: validated.profile,
      contentText: validated.contentText,
      wordCount: metrics.words,
      createdAt: now,
      updatedAt: now,
    });
    this.docs = [record, ...this.docs];
    return record;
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
    return this.docs.length < before;
  }

  async analyzeTextMetrics(text: string): Promise<TextMetrics> {
    return TextMetricsSchema.parse(computeTextMetrics(text));
  }
}

export function createWorkspaceClient(): WorkspaceClient {
  return isTauriDesktop() ? new TauriWorkspaceClient() : new BrowserPreviewWorkspaceClient();
}
