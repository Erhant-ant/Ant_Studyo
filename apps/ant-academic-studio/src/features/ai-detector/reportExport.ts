import { triggerLocalBlobDownload } from "../../core/documentCodec";
import { sanitizeExportFilename } from "../../core/documentSecurity";
import type { TranslationCatalog } from "../../i18n/types";
import {
  type AiDetectionResult,
  AiDetectionResultSchema,
  type AnalysisRunRecord,
} from "../../lib/ipc/schemas";

export function parseAnalysisRunResult(run: AnalysisRunRecord): AiDetectionResult | null {
  try {
    const raw: unknown = JSON.parse(run.resultJson);
    const parsed = AiDetectionResultSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function buildAiDetectionMarkdownReport(
  documentTitle: string,
  result: AiDetectionResult,
  t: TranslationCatalog,
): string {
  const docA = result.document_classification;
  const distB = result.segment_distribution;
  const lines: string[] = [
    `# Ant Academic Studio — ${t.aiDetector.heading}`,
    "",
    `- **Belge / Document:** ${documentTitle.trim() || t.tabsBar.untitledTab}`,
    `- **Tarih / Generated:** ${new Date().toISOString()}`,
    `- **Motor / Engine:** \`${result.engine}\``,
    `- **Dil / Detected Language:** \`${result.detected_language}\``,
    `- **Modeller / Models Used:** ${result.models_used.length > 0 ? result.models_used.map((m) => `\`${m}\``).join(", ") : "None (Insufficient Text)"}`,
    `- **Kalibrasyon / Calibration:** \`${result.calibration_status}\``,
    `- **BERTurk norm_v2:** \`${result.norm_v2_mode}\` (upstream_verified: \`${String(result.norm_v2_upstream_verified)}\`)`,
    `- **Süre / Duration:** ${result.duration_ms} ms`,
    "",
    `## ${t.aiDetector.measurementAHeading}`,
    "",
    `- **Sonuç / Classification:** ${t.aiDetector.labels[docA.label]} (\`${docA.label}\`)`,
    `- **Güven Bandı / Confidence Band:** ${t.aiDetector.confidenceBands[docA.confidence_band]} (\`${docA.confidence_band}\`)`,
    `- **Uyuşmazlık / Disagreement Detected:** \`${String(docA.disagreement_detected)}\``,
    `- **Mixed 3-Class Model Probability:** \`null\` *(binary classifiers never fabricate a 3-class mixed probability)*`,
  ];

  if (docA.detector_summaries.length > 0) {
    lines.push(
      "",
      `### ${t.aiDetector.detectorsHeading}`,
      "",
      "| Model | Segments | Raw AI Softmax | Scaled Signal | Human | Uncertain | AI |",
      "| :--- | :---: | :---: | :---: | :---: | :---: | :---: |",
    );
    for (const det of docA.detector_summaries) {
      lines.push(
        `| \`${det.model_key}\` | ${det.segments_evaluated} | ${(det.mean_raw_ai_prob * 100).toFixed(1)}% | ${(det.mean_scaled_ai_prob * 100).toFixed(1)}% | ${det.verdict_counts.human} | ${det.verdict_counts.uncertain} | ${det.verdict_counts.ai} |`,
      );
    }
  }

  lines.push(
    "",
    `## ${t.aiDetector.measurementBHeading}`,
    "",
    `| Category | Share | Words |`,
    `| :--- | :---: | :---: |`,
    `| ${t.aiDetector.distributionHuman} | ${distB.human_aligned_pct.toFixed(1)}% | ${distB.human_aligned_words} |`,
    `| ${t.aiDetector.distributionAi} | ${distB.ai_aligned_pct.toFixed(1)}% | ${distB.ai_aligned_words} |`,
    `| ${t.aiDetector.distributionUncertain} | ${distB.mixed_or_uncertain_pct.toFixed(1)}% | ${distB.mixed_or_uncertain_words} |`,
    `| ${t.aiDetector.distributionExcluded} | ${distB.unscored_or_excluded_pct.toFixed(1)}% | ${distB.unscored_or_excluded_words} |`,
    "",
    `## ${t.aiDetector.segmentsHeading}`,
    "",
  );

  for (const seg of result.segments) {
    const labelStr = t.aiDetector.labels[seg.label];
    const votesStr = seg.detector_votes
      .map(
        (v) =>
          `${v.model_key}: raw ${(v.raw_ai_prob * 100).toFixed(1)}% / scaled ${(v.scaled_ai_prob * 100).toFixed(1)}% (${v.band})`,
      )
      .join(" | ");
    lines.push(
      `### #${seg.index + 1} — ${labelStr} (${seg.word_count} ${t.sidebar.wordsUnit})`,
      seg.excluded
        ? `- ${t.aiDetector.excludedPrefix} \`${seg.exclusion_reason ?? "excluded"}\``
        : `- Disagreement: \`${String(seg.disagreement)}\`${votesStr ? ` • ${votesStr}` : ""}`,
      "",
      `> ${seg.text.replace(/\n+/g, " ")}`,
      "",
    );
  }

  lines.push(`## ${t.aiDetector.limitationsHeading}`, "");
  for (const code of result.warnings) {
    const msg = t.aiDetector.warningMessages[code] ?? code;
    lines.push(`- **\`${code}\`**: ${msg}`);
  }
  lines.push("");

  return lines.join("\n");
}

export function exportAiDetectionReport(
  format: "md" | "json",
  documentTitle: string,
  result: AiDetectionResult,
  t: TranslationCatalog,
): string {
  const baseTitle = `${documentTitle.trim() || "ant-academic-draft"}-ai-report`;
  if (format === "json") {
    const filename = sanitizeExportFilename(baseTitle, ".txt").replace(/\.txt$/i, ".json");
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        documentTitle: documentTitle.trim() || t.tabsBar.untitledTab,
        disclaimer: t.aiDetector.warningMessages.not_authorship_proof,
        result,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
    triggerLocalBlobDownload(blob, filename);
    return filename;
  }

  const filename = sanitizeExportFilename(baseTitle, ".md");
  const md = buildAiDetectionMarkdownReport(documentTitle, result, t);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  triggerLocalBlobDownload(blob, filename);
  return filename;
}
