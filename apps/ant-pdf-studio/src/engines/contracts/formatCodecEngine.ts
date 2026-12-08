import type { JSONContent } from '@tiptap/core';
import type { PageSetupConfig } from '../../core/storage/types';
import type { ArchiveAuditLimits } from './archiveEngine';
import type { EngineId, EngineInfo, EngineOperationOptions } from './pdfContentEngine';

export interface ParsedUdfPayload {
  html: string;
  plainText: string;
  pageSetup: PageSetupConfig;
  formatId: string;
  hasElectronicSignature: boolean;
  warnings: string[];
}

export interface UdfParseResult {
  document: ParsedUdfPayload;
  engineUsed: EngineId;
  durationMs: number;
  transferOverheadMs: number;
  fallbackReason?: string;
}

export interface UdfBuildResult {
  bytes: Uint8Array;
  engineUsed: EngineId;
  durationMs: number;
  transferOverheadMs: number;
  fallbackReason?: string;
}

export interface DocxInspectReport {
  hasVbaMacros: boolean;
  hasSmartArt: boolean;
  hasComments: boolean;
  hasTrackChanges: boolean;
  hasDrawingShapes: boolean;
  warnings: string[];
  entryCount: number;
  totalUncompressedBytes: number;
}

export interface DocxInspectResult {
  report: DocxInspectReport;
  engineUsed: EngineId;
  durationMs: number;
  transferOverheadMs: number;
  fallbackReason?: string;
}

/**
 * Typed engine contract for Candidate #06:
 * - Single-pass UYAP `.udf` import & DEFLATE `.udf` export
 * - Single-pass OOXML `.docx` security & structural pre-flight inspection
 */
export interface FormatCodecEngine {
  readonly id: EngineId;
  initialize(): Promise<EngineInfo>;
  getInfo(): EngineInfo;
  parseUdf(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<UdfParseResult>;
  buildUdf(
    docJson: JSONContent,
    pageSetup?: PageSetupConfig,
    options?: EngineOperationOptions,
  ): Promise<UdfBuildResult>;
  inspectDocx(
    archiveBytes: Uint8Array,
    limits?: ArchiveAuditLimits,
    options?: EngineOperationOptions,
  ): Promise<DocxInspectResult>;
  dispose(): Promise<void>;
}
