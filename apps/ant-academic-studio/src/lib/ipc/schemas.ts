import { z } from "zod";

export const LocaleSchema = z.enum(["tr-TR", "en-US"]);
export type AppLocale = z.infer<typeof LocaleSchema>;

export const ThemeIdSchema = z.enum(["emerald-desk", "obsidian-slate", "scholarly-paper"]);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const DocumentProfileSchema = z.enum(["article", "thesis", "proposal"]);
export type DocumentProfile = z.infer<typeof DocumentProfileSchema>;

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
  wordCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

export const DocumentListSchema = z.array(DocumentSummarySchema);

export const CreateDocumentInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  language: LocaleSchema,
  profile: DocumentProfileSchema,
  contentText: z.string(),
});
export type CreateDocumentInput = z.infer<typeof CreateDocumentInputSchema>;

export const TextMetricsSchema = z.object({
  words: z.number().int().nonnegative(),
  characters: z.number().int().nonnegative(),
  charactersNoSpaces: z.number().int().nonnegative(),
  graphemes: z.number().int().nonnegative(),
  sentences: z.number().int().nonnegative(),
  paragraphs: z.number().int().nonnegative(),
});
export type TextMetrics = z.infer<typeof TextMetricsSchema>;
