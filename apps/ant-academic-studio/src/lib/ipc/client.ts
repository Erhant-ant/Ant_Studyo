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
}

export class BrowserPreviewWorkspaceClient implements WorkspaceClient {
  private docs: DocumentSummary[] = [];
  private versions = new Map<string, DocumentVersion[]>();

  isDesktopRuntime(): boolean {
    return false;
  }

  async getAppDiagnostics(): Promise<AppDiagnostics> {
    return AppDiagnosticsSchema.parse({
      appName: BRAND.name,
      appVersion: BRAND.version,
      phase: "Phase 3 — Academic Editor",
      runtime: "browser-preview",
      platform: "web",
      arch: "browser",
      database: {
        ready: true,
        sqliteVersion: "in-memory-preview",
        fts5Enabled: true,
        schemaVersion: 2,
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
}

export function createWorkspaceClient(): WorkspaceClient {
  return isTauriDesktop() ? new TauriWorkspaceClient() : new BrowserPreviewWorkspaceClient();
}
