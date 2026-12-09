import { z } from "zod";

export const LocaleSchema = z.enum(["tr-TR", "en-US"]);
export type AppLocale = z.infer<typeof LocaleSchema>;

export const ThemeIdSchema = z.enum(["emerald-desk", "obsidian-slate", "scholarly-paper"]);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const DocumentProfileSchema = z.enum(["article", "thesis", "proposal"]);
export type DocumentProfile = z.infer<typeof DocumentProfileSchema>;

export const VersionTriggerSchema = z.enum(["manual", "autosave", "import", "before_restore"]);
export type VersionTrigger = z.infer<typeof VersionTriggerSchema>;

export const DatabaseHealthSchema = z.object({
  ready: z.boolean(),
  sqliteVersion: z.string(),
  fts5Enabled: z.boolean(),
  schemaVersion: z.number().int().nonnegative(),
  documentCount: z.number().int().nonnegative(),
});
export type DatabaseHealth = z.infer<typeof DatabaseHealthSchema>;

export const SecurityPostureSchema = z.object({
  localOnly: z.boolean(),
  telemetryEnabled: z.boolean(),
  cloudUploadsAllowed: z.boolean(),
  ollamaEndpoint: z.string(),
  trustRemoteCode: z.boolean(),
});
export type SecurityPosture = z.infer<typeof SecurityPostureSchema>;

export const AppDiagnosticsSchema = z.object({
  appName: z.string(),
  appVersion: z.string(),
  phase: z.string(),
  runtime: z.enum(["tauri-desktop", "browser-preview"]),
  platform: z.string(),
  arch: z.string(),
  database: DatabaseHealthSchema,
  security: SecurityPostureSchema,
});
export type AppDiagnostics = z.infer<typeof AppDiagnosticsSchema>;

export const DocumentSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  language: LocaleSchema,
  profile: DocumentProfileSchema,
  contentText: z.string(),
  contentHtml: z.string().default(""),
  wordCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

export const DocumentListSchema = z.array(DocumentSummarySchema);

export const DocumentVersionSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  contentText: z.string(),
  contentHtml: z.string().default(""),
  wordCount: z.number().int().nonnegative(),
  triggerReason: VersionTriggerSchema,
  createdAt: z.string(),
});
export type DocumentVersion = z.infer<typeof DocumentVersionSchema>;

export const DocumentVersionListSchema = z.array(DocumentVersionSchema);

export const CreateDocumentInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  language: LocaleSchema,
  profile: DocumentProfileSchema,
  contentText: z.string(),
  contentHtml: z.string().default(""),
});
export type CreateDocumentInput = z.input<typeof CreateDocumentInputSchema>;

export const UpdateDocumentInputSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  language: LocaleSchema,
  profile: DocumentProfileSchema,
  contentText: z.string(),
  contentHtml: z.string().default(""),
});
export type UpdateDocumentInput = z.input<typeof UpdateDocumentInputSchema>;

export const SaveVersionInputSchema = z.object({
  documentId: z.string().min(1),
  contentText: z.string(),
  contentHtml: z.string().default(""),
  triggerReason: VersionTriggerSchema,
});
export type SaveVersionInput = z.input<typeof SaveVersionInputSchema>;

export const TextMetricsSchema = z.object({
  words: z.number().int().nonnegative(),
  characters: z.number().int().nonnegative(),
  charactersNoSpaces: z.number().int().nonnegative(),
  graphemes: z.number().int().nonnegative(),
  sentences: z.number().int().nonnegative(),
  paragraphs: z.number().int().nonnegative(),
});
export type TextMetrics = z.infer<typeof TextMetricsSchema>;

export const AiPerformanceProfileSchema = z.enum(["economic", "balanced", "high_performance"]);
export type AiPerformanceProfile = z.infer<typeof AiPerformanceProfileSchema>;

export const AiProbeTargetSchema = z.enum(["berturk", "xlmr", "minilm", "ollama_qwen"]);
export type AiProbeTarget = z.infer<typeof AiProbeTargetSchema>;

export const ModelSlotStatusSchema = z.object({
  key: z.string(),
  hfId: z.string(),
  role: z.string(),
  cachedLocally: z.boolean(),
  loaded: z.boolean(),
  snapshotDir: z.string().nullable().optional(),
  lastLoadMs: z.number().int().nonnegative().nullable().optional(),
});
export type ModelSlotStatus = z.infer<typeof ModelSlotStatusSchema>;

export const OllamaStatusSchema = z.object({
  endpoint: z.string(),
  reachable: z.boolean(),
  defaultModel: z.string(),
  defaultModelAvailable: z.boolean(),
  installedModels: z.array(z.string()),
  blockedModels: z.array(z.string()),
  error: z.string().nullable().optional(),
});
export type OllamaStatus = z.infer<typeof OllamaStatusSchema>;

export const AiRuntimeStatusSchema = z.object({
  pythonAvailable: z.boolean(),
  workerRunning: z.boolean(),
  workerPid: z.number().int().positive().nullable().optional(),
  pythonVersion: z.string().nullable().optional(),
  profile: AiPerformanceProfileSchema,
  ramRssMb: z.number().nonnegative(),
  activeJobId: z.string().nullable().optional(),
  offlineEnforced: z.boolean(),
  trustRemoteCode: z.boolean(),
  models: z.array(ModelSlotStatusSchema),
  ollama: OllamaStatusSchema,
  error: z.string().nullable().optional(),
});
export type AiRuntimeStatus = z.infer<typeof AiRuntimeStatusSchema>;

export const AiProbeInputSchema = z.object({
  target: AiProbeTargetSchema,
  text: z.string().optional(),
  jobId: z.string().optional(),
});
export type AiProbeInput = z.input<typeof AiProbeInputSchema>;

export const AiProbeResultSchema = z.object({
  jobId: z.string(),
  target: z.string(),
  loadMs: z.number().int().nonnegative(),
  inferenceMs: z.number().int().nonnegative(),
  ramRssMb: z.number().nonnegative(),
  tokensPerSec: z.number().nullable().optional(),
  calibrated: z.boolean().nullable().optional(),
  jsonValid: z.boolean().nullable().optional(),
  details: z.record(z.string(), z.unknown()),
});
export type AiProbeResult = z.infer<typeof AiProbeResultSchema>;

export const AiUnloadResultSchema = z.object({
  unloadedHfModels: z.array(z.string()),
  ollamaUnloaded: z.boolean(),
  ramAfterMb: z.number().nonnegative(),
  ramFreedMb: z.number().nonnegative(),
});
export type AiUnloadResult = z.infer<typeof AiUnloadResultSchema>;

export const AiJobEventSchema = z.object({
  jobId: z.string(),
  state: z.enum(["queued", "running", "completed", "cancelled", "error"]),
  message: z.string(),
  percent: z.number().int().min(0).max(100),
});
export type AiJobEvent = z.infer<typeof AiJobEventSchema>;
