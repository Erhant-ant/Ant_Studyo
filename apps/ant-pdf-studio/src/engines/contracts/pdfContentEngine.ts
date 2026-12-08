export type EngineId = 'rust-wasm' | 'typescript';

export type TaskPriority = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/**
 * Explicit task prioritization ladder (higher urgency = lower numeric priority).
 */
export const TASK_PRIORITY = {
  USER_INTERACTION: 1 as TaskPriority,
  FIRST_PAGE: 2 as TaskPriority,
  VISIBLE_RENDER: 3 as TaskPriority,
  ACTIVE_EDIT: 4 as TaskPriority,
  USER_SAVE: 5 as TaskPriority,
  TEXT_SEARCH: 6 as TaskPriority,
  THUMBNAIL: 7 as TaskPriority,
  BACKGROUND_INDEX: 8 as TaskPriority,
} as const;

export interface EngineInfo {
  id: EngineId;
  name: string;
  version: string;
  capabilities: string[];
  initialized: boolean;
  initDurationMs: number;
  usesWorker: boolean;
}

export interface EngineMemoryStats {
  engineId: EngineId;
  openHandles: number;
  storedStreamBytes: number;
  totalOperations: number;
  wasmLinearMemoryBytes?: number;
}

export interface ContentExciseTarget {
  blockId: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface TextOperatorSpanInfo {
  kind: 'tj' | 'tJ' | 'singleQuote' | 'doubleQuote';
  startByte: number;
  endByte: number;
  originX: number;
  originY: number;
  endX: number;
  endY: number;
  bbox: { minX: number; maxX: number; minY: number; maxY: number };
  fontName?: string | null;
  fontSize: number;
  rotationDeg: number;
  renderMode: number;
  glyphCount: number;
}

export interface XObjectInvocationInfo {
  resourceName: string;
  startByte: number;
  endByte: number;
  ctm: [number, number, number, number, number, number];
}

export interface StreamAnalysisResult {
  engineUsed: EngineId;
  fallbackReason?: string;
  durationMs: number;
  inputBytes: number;
  tokenCount: number;
  operatorCount: number;
  textObjectCount: number;
  textOperators: TextOperatorSpanInfo[];
  xobjectInvocations: XObjectInvocationInfo[];
  hasRotatedText: boolean;
  hasInvisibleText: boolean;
  warnings: string[];
}

export interface TargetExciseOutcomeInfo {
  blockId: string;
  excisedCount: number;
  partialTjSplits: number;
}

export interface ContentExciseResult {
  engineUsed: EngineId;
  fallbackReason?: string;
  durationMs: number;
  transferOverheadMs: number;
  rewrittenBytes: Uint8Array;
  totalExcised: number;
  partialTjSplits: number;
  targetOutcomes: TargetExciseOutcomeInfo[];
  xobjectInvocations: XObjectInvocationInfo[];
}

export interface EngineOperationOptions {
  priority?: TaskPriority;
  signal?: AbortSignal;
  timeoutMs?: number;
  onProgress?: (percent: number, stage: string) => void;
}

export type EngineErrorCode =
  | 'INIT_FAILED'
  | 'CANCELLED'
  | 'TIMEOUT'
  | 'QUEUE_FULL'
  | 'WORKER_CRASHED'
  | 'INPUT_TOO_LARGE'
  | 'INVALID_HANDLE'
  | 'ENCRYPTED_PDF'
  | 'INVALID_PDF'
  | 'INVALID_PAGE_SELECTION'
  | 'UNSAFE_ARCHIVE_PATH'
  | 'ZIP_BOMB'
  | 'INVALID_ARCHIVE'
  | 'XML_ENTITY_BOMB'
  | 'EXECUTION_FAILED';

export class EngineError extends Error {
  readonly code: EngineErrorCode;
  readonly engineId: EngineId;
  readonly recoverable: boolean;

  constructor(
    code: EngineErrorCode,
    engineId: EngineId,
    message: string,
    options: { recoverable?: boolean; cause?: unknown } = {},
  ) {
    super(message);
    this.name = 'EngineError';
    this.code = code;
    this.engineId = engineId;
    this.recoverable = options.recoverable ?? false;
    if (options.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

export interface PdfContentEngine {
  readonly id: EngineId;
  initialize(): Promise<EngineInfo>;
  getInfo(): EngineInfo;
  getMemoryStats(): Promise<EngineMemoryStats>;
  openDocument(): Promise<number>;
  registerPageStream(
    handle: number,
    pageNumber: number,
    streamBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<number>;
  clearPageStreams(handle: number, pageNumber: number): Promise<void>;
  closeDocument(handle: number): Promise<boolean>;
  analyzeStream(
    streamBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<StreamAnalysisResult>;
  exciseStream(
    streamBytes: Uint8Array,
    targets: ContentExciseTarget[],
    options?: EngineOperationOptions,
  ): Promise<ContentExciseResult>;
  exciseRegisteredStream(
    handle: number,
    pageNumber: number,
    streamIndex: number,
    targets: ContentExciseTarget[],
    options?: EngineOperationOptions,
  ): Promise<ContentExciseResult>;
  dispose(): Promise<void>;
}
