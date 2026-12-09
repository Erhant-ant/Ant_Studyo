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

export const DetectionLabelSchema = z.enum([
  "human",
  "ai",
  "mixed",
  "uncertain",
  "insufficient_text",
  "excluded",
]);
export type DetectionLabel = z.infer<typeof DetectionLabelSchema>;

export const ConfidenceBandSchema = z.enum(["high", "moderate", "low", "none"]);
export type ConfidenceBand = z.infer<typeof ConfidenceBandSchema>;

export const DetectorVoteSchema = z.object({
  model_key: z.enum(["berturk", "xlmr"]),
  raw_logits: z.array(z.number()).length(2),
  raw_ai_prob: z.number().min(0).max(1),
  scaled_ai_prob: z.number().min(0).max(1),
  band: z.enum(["human", "ai", "uncertain"]),
  below_min_words: z.boolean(),
});
export type DetectorVote = z.infer<typeof DetectorVoteSchema>;

export const SentenceDetectionSchema = z.object({
  index: z.number().int().nonnegative(),
  text: z.string(),
  start_char: z.number().int().nonnegative(),
  end_char: z.number().int().nonnegative(),
  word_count: z.number().int().nonnegative(),
  label: DetectionLabelSchema,
  confidence_band: ConfidenceBandSchema,
  signal_strength: z.number().min(0).max(1),
  disagreement: z.boolean(),
  disagreement_delta: z.number().nullable(),
  lower_reliability: z.literal(true),
  detector_votes: z.array(DetectorVoteSchema),
});
export type SentenceDetection = z.infer<typeof SentenceDetectionSchema>;

export const SegmentDetectionSchema = z.object({
  index: z.number().int().nonnegative(),
  text: z.string(),
  start_char: z.number().int().nonnegative(),
  end_char: z.number().int().nonnegative(),
  word_count: z.number().int().nonnegative(),
  language: z.enum(["tr", "en", "unknown"]),
  excluded: z.boolean(),
  exclusion_reason: z.string().nullable(),
  window_count: z.number().int().nonnegative(),
  label: DetectionLabelSchema,
  confidence_band: ConfidenceBandSchema,
  signal_strength: z.number().min(0).max(1),
  disagreement: z.boolean(),
  disagreement_delta: z.number().nullable(),
  short_segment_warning: z.boolean(),
  detector_votes: z.array(DetectorVoteSchema),
  sentences: z.array(SentenceDetectionSchema),
});
export type SegmentDetection = z.infer<typeof SegmentDetectionSchema>;

export const DetectorSummarySchema = z.object({
  model_key: z.enum(["berturk", "xlmr"]),
  segments_evaluated: z.number().int().nonnegative(),
  mean_raw_ai_prob: z.number().min(0).max(1),
  mean_scaled_ai_prob: z.number().min(0).max(1),
  verdict_counts: z.object({
    human: z.number().int().nonnegative(),
    ai: z.number().int().nonnegative(),
    uncertain: z.number().int().nonnegative(),
  }),
});
export type DetectorSummary = z.infer<typeof DetectorSummarySchema>;

export const DocumentClassificationSchema = z.object({
  label: z.enum(["human", "ai", "mixed", "uncertain", "insufficient_text"]),
  confidence_band: ConfidenceBandSchema,
  calibration_status: z.enum(["uncalibrated_heuristic_temperature", "calibrated_holdout"]),
  low_context_warning: z.boolean(),
  disagreement_detected: z.boolean(),
  mixed_derivation: z.string().nullable(),
  signal_scores: z.object({
    human_signal: z.number().min(0).max(1).nullable(),
    ai_signal: z.number().min(0).max(1).nullable(),
    mixed_signal: z.null(),
  }),
  detector_summaries: z.array(DetectorSummarySchema),
});
export type DocumentClassification = z.infer<typeof DocumentClassificationSchema>;

export const SegmentDistributionSchema = z.object({
  total_segments: z.number().int().nonnegative(),
  analyzed_segments: z.number().int().nonnegative(),
  excluded_segments: z.number().int().nonnegative(),
  insufficient_segments: z.number().int().nonnegative(),
  qualified_words: z.number().int().nonnegative(),
  excluded_words: z.number().int().nonnegative(),
  human_aligned_words: z.number().int().nonnegative(),
  ai_aligned_words: z.number().int().nonnegative(),
  mixed_or_uncertain_words: z.number().int().nonnegative(),
  unscored_or_excluded_words: z.number().int().nonnegative(),
  human_aligned_pct: z.number().min(0).max(100),
  ai_aligned_pct: z.number().min(0).max(100),
  mixed_or_uncertain_pct: z.number().min(0).max(100),
  unscored_or_excluded_pct: z.number().min(0).max(100),
});
export type SegmentDistribution = z.infer<typeof SegmentDistributionSchema>;

export const AiDetectionInputSchema = z.object({
  text: z.string().max(250_000),
  language: LocaleSchema.optional(),
  documentId: z.string().optional(),
  includeSentences: z.boolean().optional(),
  jobId: z.string().optional(),
});
export type AiDetectionInput = z.input<typeof AiDetectionInputSchema>;

export const AiDetectionResultSchema = z.object({
  engine: z.string(),
  detected_language: z.enum(["tr", "en", "mixed", "unknown"]),
  models_used: z.array(z.string()),
  model_versions: z.record(z.string(), z.string()),
  norm_v2_mode: z.string(),
  norm_v2_upstream_verified: z.boolean(),
  calibration_status: z.enum(["uncalibrated_heuristic_temperature", "calibrated_holdout"]),
  duration_ms: z.number().int().nonnegative(),
  ram_rss_mb: z.number().nonnegative(),
  cache_stats: z
    .object({
      hits: z.number().int().nonnegative(),
      misses: z.number().int().nonnegative(),
    })
    .optional(),
  document_classification: DocumentClassificationSchema,
  segment_distribution: SegmentDistributionSchema,
  segments: z.array(SegmentDetectionSchema),
  warnings: z.array(z.string()),
});
export type AiDetectionResult = z.infer<typeof AiDetectionResultSchema>;

export const AnalysisRunRecordSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  engine: z.string(),
  modelVersionsJson: z.string(),
  calibrationState: z.string(),
  resultJson: z.string(),
  durationMs: z.number().int().nonnegative(),
  createdAt: z.string(),
});
export type AnalysisRunRecord = z.infer<typeof AnalysisRunRecordSchema>;
export const AnalysisRunListSchema = z.array(AnalysisRunRecordSchema);

export const PersonalDictionaryEntrySchema = z.object({
  id: z.string(),
  term: z.string(),
  language: LocaleSchema,
  discipline: z.string(),
  createdAt: z.string(),
});
export type PersonalDictionaryEntry = z.infer<typeof PersonalDictionaryEntrySchema>;
export const PersonalDictionaryListSchema = z.array(PersonalDictionaryEntrySchema);

export const AddDictionaryTermInputSchema = z.object({
  term: z.string().trim().min(1).max(100),
  language: LocaleSchema,
  discipline: z.string().trim().max(60).optional(),
});
export type AddDictionaryTermInput = z.input<typeof AddDictionaryTermInputSchema>;

export const IgnoredRuleEntrySchema = z.object({
  id: z.string(),
  documentId: z.string(),
  ruleCode: z.string(),
  spanHash: z.string(),
  createdAt: z.string(),
});
export type IgnoredRuleEntry = z.infer<typeof IgnoredRuleEntrySchema>;
export const IgnoredRuleListSchema = z.array(IgnoredRuleEntrySchema);

export const AddIgnoredRuleInputSchema = z.object({
  documentId: z.string().min(1),
  ruleCode: z.string().trim().min(1).max(80),
  spanHash: z.string().trim().min(1).max(64),
});
export type AddIgnoredRuleInput = z.input<typeof AddIgnoredRuleInputSchema>;

export const AcademicReviewInputSchema = z.object({
  text: z.string().trim().min(1).max(12_000),
  language: LocaleSchema,
  profile: DocumentProfileSchema.optional(),
  maxSuggestions: z.number().int().min(1).max(8).optional(),
  jobId: z.string().optional(),
});
export type AcademicReviewInput = z.input<typeof AcademicReviewInputSchema>;

export const IntegrityStatusSchema = z.enum(["pass", "warn", "blocked"]);
export type IntegrityStatus = z.infer<typeof IntegrityStatusSchema>;

export const IntegrityViolationSchema = z.object({
  code: z.string(),
  severity: z.enum(["block", "warn"]),
  message: z.string(),
  detail: z.string().nullable().optional(),
});
export type IntegrityViolation = z.infer<typeof IntegrityViolationSchema>;

export const PreservedEntitiesSummarySchema = z.object({
  numbers_count: z.number().int().nonnegative(),
  statistics_count: z.number().int().nonnegative(),
  citations_count: z.number().int().nonnegative(),
  dois_urls_count: z.number().int().nonnegative(),
  scientific_terms_count: z.number().int().nonnegative(),
});
export type PreservedEntitiesSummary = z.infer<typeof PreservedEntitiesSummarySchema>;

export const IntegrityCheckResultSchema = z.object({
  status: IntegrityStatusSchema,
  semantic_similarity: z.number().min(-1).max(1).nullable(),
  minilm_used: z.boolean(),
  semantic_not_standalone_proof: z.boolean(),
  violations: z.array(IntegrityViolationSchema),
  preserved_entities: PreservedEntitiesSummarySchema,
});
export type IntegrityCheckResult = z.infer<typeof IntegrityCheckResultSchema>;

export const VerifyIntegrityInputSchema = z.object({
  original: z.string().trim().min(1).max(4000),
  suggested: z.string().trim().min(1).max(4000),
  sourceText: z.string().max(250_000).optional(),
  language: LocaleSchema,
  useMinilm: z.boolean().optional(),
  jobId: z.string().optional(),
});
export type VerifyIntegrityInput = z.input<typeof VerifyIntegrityInputSchema>;

export const VerifyIntegrityResponseSchema = IntegrityCheckResultSchema.extend({
  engine: z.string(),
  language: LocaleSchema,
  original: z.string(),
  suggested: z.string(),
  duration_ms: z.number().int().nonnegative(),
  minilm_duration_ms: z.number().int().nonnegative().nullable().optional(),
  ram_rss_mb: z.number().nonnegative(),
});
export type VerifyIntegrityResponse = z.infer<typeof VerifyIntegrityResponseSchema>;

export const LlmAcademicSuggestionSchema = z.object({
  id: z.string(),
  rule_code: z.string(),
  span_hash: z.string(),
  category: z.enum(["academic_tone", "clarity", "sentence_flow", "grammar", "terminology"]),
  original: z.string(),
  suggested: z.string(),
  start_char: z.number().int().nonnegative(),
  end_char: z.number().int().nonnegative(),
  explanation: z.string(),
  validation_warning: z.string().nullable(),
  integrity: IntegrityCheckResultSchema.optional(),
});
export type LlmAcademicSuggestion = z.infer<typeof LlmAcademicSuggestionSchema>;

export const AcademicReviewResultSchema = z.object({
  engine: z.string(),
  model: z.string(),
  language: LocaleSchema,
  profile: DocumentProfileSchema,
  json_valid: z.boolean(),
  suggestions: z.array(LlmAcademicSuggestionSchema),
  blocked_suggestions: z.array(LlmAcademicSuggestionSchema).optional().default([]),
  rejected_phantom_count: z.number().int().nonnegative(),
  blocked_integrity_count: z.number().int().nonnegative().optional().default(0),
  duration_ms: z.number().int().nonnegative(),
  minilm_duration_ms: z.number().int().nonnegative().nullable().optional(),
  tokens_per_sec: z.number().nullable().optional(),
  ram_rss_mb: z.number().nonnegative(),
});
export type AcademicReviewResult = z.infer<typeof AcademicReviewResultSchema>;

export const WordSynonymsInputSchema = z.object({
  word: z.string().trim().min(1).max(80),
  sentence: z.string().trim().min(1).max(1500),
  language: LocaleSchema,
  profile: DocumentProfileSchema.optional(),
  jobId: z.string().optional(),
});
export type WordSynonymsInput = z.input<typeof WordSynonymsInputSchema>;

export const WordRecommendationSchema = z.object({
  term: z.string(),
  group: z.enum(["academic", "simpler", "contextual"]),
  cross_lingual_equivalent: z.string(),
  nuance_note: z.string(),
  why_suitable: z.string(),
  usage_example: z.string(),
});
export type WordRecommendation = z.infer<typeof WordRecommendationSchema>;

export const WordSynonymsResultSchema = z.object({
  engine: z.string(),
  model: z.string(),
  word: z.string(),
  sentence: z.string(),
  language: LocaleSchema,
  context_role: z.string(),
  json_valid: z.boolean(),
  recommendations: z.array(WordRecommendationSchema),
  duration_ms: z.number().int().nonnegative(),
  tokens_per_sec: z.number().nullable().optional(),
  ram_rss_mb: z.number().nonnegative(),
});
export type WordSynonymsResult = z.infer<typeof WordSynonymsResultSchema>;

export const ReferenceRecordSchema = z.object({
  id: z.string(),
  citekey: z.string(),
  title: z.string(),
  authorsJson: z.string(),
  year: z.string(),
  venue: z.string(),
  doi: z.string(),
  cslJson: z.string(),
  sourceFormat: z.string(),
  verifiedStatus: z.string(),
  createdAt: z.string(),
});
export type ReferenceRecord = z.infer<typeof ReferenceRecordSchema>;
export const ReferenceListSchema = z.array(ReferenceRecordSchema);

export const UpsertReferenceInputSchema = z.object({
  citekey: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(600),
  authorsJson: z.string().default("[]"),
  year: z.string().max(16).default(""),
  venue: z.string().max(240).default(""),
  doi: z.string().max(200).default(""),
  cslJson: z.string().default("{}"),
  sourceFormat: z.enum(["bibtex", "ris", "csl_json", "manual"]).default("manual"),
});
export type UpsertReferenceInput = z.input<typeof UpsertReferenceInputSchema>;

export const LocalCorpusDocInputSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  text: z.string().max(250_000),
});
export type LocalCorpusDocInput = z.input<typeof LocalCorpusDocInputSchema>;

export const LocalSimilarityInputSchema = z.object({
  activeText: z.string().max(250_000),
  activeTitle: z.string().optional(),
  activeDocumentId: z.string().optional(),
  corpusDocuments: z.array(LocalCorpusDocInputSchema).max(40).optional(),
  jobId: z.string().optional(),
});
export type LocalSimilarityInput = z.input<typeof LocalSimilarityInputSchema>;

export const LocalSimilarityMatchSchema = z.object({
  id: z.string(),
  scope: z.enum(["self_duplicate", "local_library"]),
  match_type: z.enum([
    "duplicate_paragraph",
    "direct_quote_overlap",
    "uncited_high_similarity",
    "semantic_overlap",
  ]),
  source_paragraph_index: z.number().int().nonnegative(),
  source_start_char: z.number().int().nonnegative(),
  source_end_char: z.number().int().nonnegative(),
  source_excerpt: z.string(),
  target_document_id: z.string().nullable(),
  target_document_title: z.string(),
  target_paragraph_index: z.number().int().nonnegative(),
  target_excerpt: z.string(),
  semantic_similarity: z.number().min(-1).max(1).nullable(),
  lexical_overlap: z.number().min(0).max(1),
  is_direct_quote: z.boolean(),
  has_citation: z.boolean(),
});
export type LocalSimilarityMatch = z.infer<typeof LocalSimilarityMatchSchema>;

export const LocalSimilarityResultSchema = z.object({
  engine: z.string(),
  minilm_used: z.boolean(),
  active_paragraphs: z.number().int().nonnegative(),
  corpus_documents_scanned: z.number().int().nonnegative(),
  corpus_paragraphs_scanned: z.number().int().nonnegative(),
  direct_quote_paragraphs: z.number().int().nonnegative(),
  matches: z.array(LocalSimilarityMatchSchema),
  duration_ms: z.number().int().nonnegative(),
  ram_rss_mb: z.number().nonnegative(),
  scope_notice: z.string(),
});
export type LocalSimilarityResult = z.infer<typeof LocalSimilarityResultSchema>;

export const VerifyDoiInputSchema = z.object({
  doi: z.string().trim().min(5).max(200),
  referenceId: z.string().optional(),
  explicitUserConsent: z.boolean(),
  provider: z.enum(["auto", "crossref", "openalex"]).optional(),
  jobId: z.string().optional(),
});
export type VerifyDoiInput = z.input<typeof VerifyDoiInputSchema>;

export const DoiMetadataSchema = z.object({
  doi: z.string(),
  title: z.string(),
  authors: z.array(z.string()),
  year: z.string(),
  venue: z.string(),
  url: z.string(),
});
export type DoiMetadata = z.infer<typeof DoiMetadataSchema>;

export const VerifyDoiResultSchema = z.object({
  engine: z.string(),
  doi: z.string(),
  status: z.enum(["verified_crossref", "verified_openalex", "not_found", "network_error"]),
  provider_used: z.enum(["crossref", "openalex"]).nullable(),
  metadata: DoiMetadataSchema.nullable(),
  honesty_note: z.string(),
  duration_ms: z.number().int().nonnegative(),
  error: z.string().nullable(),
});
export type VerifyDoiResult = z.infer<typeof VerifyDoiResultSchema>;
