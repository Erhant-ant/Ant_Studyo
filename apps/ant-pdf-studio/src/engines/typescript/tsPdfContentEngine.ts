import {
  EngineError,
  type ContentExciseResult,
  type ContentExciseTarget,
  type EngineInfo,
  type EngineMemoryStats,
  type EngineOperationOptions,
  type PdfContentEngine,
  type StreamAnalysisResult,
  type TextOperatorSpanInfo,
  type XObjectInvocationInfo,
} from '../contracts/pdfContentEngine';

type Mat6 = [number, number, number, number, number, number];

function multiplyMat(m1: Mat6, m2: Mat6): Mat6 {
  return [
    m2[0] * m1[0] + m2[1] * m1[2],
    m2[0] * m1[1] + m2[1] * m1[3],
    m2[2] * m1[0] + m2[3] * m1[2],
    m2[2] * m1[1] + m2[3] * m1[3],
    m2[4] * m1[0] + m2[5] * m1[2] + m1[4],
    m2[4] * m1[1] + m2[5] * m1[3] + m1[5],
  ];
}

function applyMat(m: Mat6, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

interface StreamToken {
  type: 'number' | 'string' | 'hex' | 'array' | 'name' | 'dict' | 'operator' | 'bool';
  raw: string;
  start: number;
  end: number;
  numVal?: number;
}

function isWs(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d || code === 0x0c || code === 0x00;
}

function isDelim(code: number): boolean {
  return (
    code === 0x28 ||
    code === 0x29 ||
    code === 0x3c ||
    code === 0x3e ||
    code === 0x5b ||
    code === 0x5d ||
    code === 0x7b ||
    code === 0x7d ||
    code === 0x2f ||
    code === 0x25
  );
}

export function latin1ToBytes(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export function bytesToLatin1(bytes: Uint8Array): string {
  let out = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    out += String.fromCharCode(...sub);
  }
  return out;
}

export function tokenizePdfContentStreamTs(src: string): StreamToken[] {
  const tokens: StreamToken[] = [];
  const len = src.length;
  let i = 0;

  while (i < len) {
    const ch = src.charCodeAt(i);
    if (isWs(ch)) {
      i++;
      continue;
    }
    if (ch === 0x25) {
      while (i < len && src.charCodeAt(i) !== 0x0a && src.charCodeAt(i) !== 0x0d) i++;
      continue;
    }
    if (ch === 0x28) {
      const start = i++;
      let depth = 1;
      while (i < len && depth > 0) {
        const c = src.charCodeAt(i);
        if (c === 0x5c) {
          i += 2;
          continue;
        }
        if (c === 0x28) depth++;
        else if (c === 0x29) depth--;
        i++;
      }
      tokens.push({ type: 'string', raw: src.slice(start, i), start, end: i });
      continue;
    }
    if (ch === 0x3c) {
      if (src.charCodeAt(i + 1) === 0x3c) {
        const start = i;
        i += 2;
        let depth = 1;
        while (i < len && depth > 0) {
          if (src.charCodeAt(i) === 0x3c && src.charCodeAt(i + 1) === 0x3c) {
            depth++;
            i += 2;
          } else if (src.charCodeAt(i) === 0x3e && src.charCodeAt(i + 1) === 0x3e) {
            depth--;
            i += 2;
          } else {
            i++;
          }
        }
        tokens.push({ type: 'dict', raw: src.slice(start, i), start, end: i });
      } else {
        const start = i++;
        while (i < len && src.charCodeAt(i) !== 0x3e) i++;
        if (i < len) i++;
        tokens.push({ type: 'hex', raw: src.slice(start, i), start, end: i });
      }
      continue;
    }
    if (ch === 0x5b) {
      const start = i++;
      let depth = 1;
      while (i < len && depth > 0) {
        const c = src.charCodeAt(i);
        if (c === 0x28) {
          i++;
          let pDepth = 1;
          while (i < len && pDepth > 0) {
            const pc = src.charCodeAt(i);
            if (pc === 0x5c) {
              i += 2;
              continue;
            }
            if (pc === 0x28) pDepth++;
            else if (pc === 0x29) pDepth--;
            i++;
          }
          continue;
        }
        if (c === 0x5b) depth++;
        else if (c === 0x5d) depth--;
        i++;
      }
      tokens.push({ type: 'array', raw: src.slice(start, i), start, end: i });
      continue;
    }
    if (ch === 0x2f) {
      const start = i++;
      while (i < len && !isWs(src.charCodeAt(i)) && !isDelim(src.charCodeAt(i))) i++;
      tokens.push({ type: 'name', raw: src.slice(start, i), start, end: i });
      continue;
    }

    const start = i;
    while (i < len && !isWs(src.charCodeAt(i)) && !isDelim(src.charCodeAt(i))) i++;
    if (i === start) {
      i++;
      continue;
    }
    const raw = src.slice(start, i);
    if (raw === 'ID') {
      const eiIdx = src.indexOf('EI', i);
      if (eiIdx !== -1) {
        i = eiIdx + 2;
        continue;
      }
    }
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)) {
      tokens.push({ type: 'number', raw, start, end: i, numVal: Number(raw) });
    } else if (raw === 'true' || raw === 'false' || raw === 'null') {
      tokens.push({ type: 'bool', raw, start, end: i });
    } else {
      tokens.push({ type: 'operator', raw, start, end: i });
    }
  }

  return tokens;
}

export interface LegacyTargetExciseBox {
  blockId: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  excisedCount: number;
}

/**
 * Baseline pure-TypeScript PDF content-stream operator exciser.
 * Preserved cleanly as the verified reference implementation and controlled fallback engine.
 */
export function exciseTextOperatorsFromStreamTs(
  rawStreamLatin1: string,
  targets: LegacyTargetExciseBox[],
): { rewritten: string; totalExcised: number; xobjectInvocations: XObjectInvocationInfo[] } {
  if (targets.length === 0) {
    return { rewritten: rawStreamLatin1, totalExcised: 0, xobjectInvocations: [] };
  }

  const tokens = tokenizePdfContentStreamTs(rawStreamLatin1);
  const ctmStack: Mat6[] = [];
  let ctm: Mat6 = [1, 0, 0, 1, 0, 0];
  let inText = false;
  let tm: Mat6 = [1, 0, 0, 1, 0, 0];
  let tlm: Mat6 = [1, 0, 0, 1, 0, 0];
  let leading = 0;

  let operands: StreamToken[] = [];
  const edits: Array<{ start: number; end: number; replacement: string }> = [];
  const xobjectInvocations: XObjectInvocationInfo[] = [];
  let totalExcised = 0;

  const numAt = (idx: number): number => operands[idx]?.numVal ?? 0;

  for (const tok of tokens) {
    if (tok.type !== 'operator') {
      operands.push(tok);
      continue;
    }

    const op = tok.raw;

    if (op === 'q') {
      ctmStack.push([...ctm]);
    } else if (op === 'Q') {
      ctm = ctmStack.pop() ?? [1, 0, 0, 1, 0, 0];
    } else if (op === 'cm' && operands.length >= 6) {
      const m: Mat6 = [numAt(0), numAt(1), numAt(2), numAt(3), numAt(4), numAt(5)];
      ctm = multiplyMat(ctm, m);
    } else if (op === 'Do' && operands.length >= 1) {
      const nameTok = operands[operands.length - 1];
      if (nameTok.type === 'name') {
        xobjectInvocations.push({
          resourceName: nameTok.raw,
          startByte: nameTok.start,
          endByte: tok.end,
          ctm: [...ctm],
        });
      }
    } else if (op === 'BT') {
      inText = true;
      tm = [1, 0, 0, 1, 0, 0];
      tlm = [1, 0, 0, 1, 0, 0];
    } else if (op === 'ET') {
      inText = false;
    } else if (inText && op === 'Tm' && operands.length >= 6) {
      tm = [numAt(0), numAt(1), numAt(2), numAt(3), numAt(4), numAt(5)];
      tlm = [...tm];
    } else if (inText && (op === 'Td' || op === 'TD') && operands.length >= 2) {
      const tx = numAt(0);
      const ty = numAt(1);
      if (op === 'TD') leading = -ty;
      tlm = multiplyMat(tlm, [1, 0, 0, 1, tx, ty]);
      tm = [...tlm];
    } else if (inText && op === 'TL' && operands.length >= 1) {
      leading = numAt(0);
    } else if (inText && op === 'T*') {
      tlm = multiplyMat(tlm, [1, 0, 0, 1, 0, -leading]);
      tm = [...tlm];
    } else if (inText && (op === 'Tj' || op === 'TJ' || op === "'" || op === '"')) {
      if (op === "'" || op === '"') {
        tlm = multiplyMat(tlm, [1, 0, 0, 1, 0, -leading]);
        tm = [...tlm];
      }
      const [px, py] = applyMat(ctm, tm[4], tm[5]);
      const matched = targets.find(
        (t) => px >= t.minX && px <= t.maxX && py >= t.minY && py <= t.maxY,
      );

      if (matched) {
        const startOffset = operands.length > 0 ? operands[0].start : tok.start;
        const endOffset = tok.end;
        const replacement = op === "'" || op === '"' ? ' T* ' : ' ';
        edits.push({ start: startOffset, end: endOffset, replacement });
        matched.excisedCount++;
        totalExcised++;
      }
    }

    operands = [];
  }

  if (edits.length === 0) {
    return { rewritten: rawStreamLatin1, totalExcised: 0, xobjectInvocations };
  }

  edits.sort((a, b) => a.start - b.start);
  const chunks: string[] = [];
  let cursor = 0;
  for (const e of edits) {
    if (e.start < cursor) continue;
    chunks.push(rawStreamLatin1.slice(cursor, e.start), e.replacement);
    cursor = e.end;
  }
  chunks.push(rawStreamLatin1.slice(cursor));
  return { rewritten: chunks.join(''), totalExcised, xobjectInvocations };
}

interface StoredTsDoc {
  pages: Map<number, Uint8Array[]>;
  bytes: number;
}

export class TypeScriptPdfContentEngine implements PdfContentEngine {
  readonly id = 'typescript' as const;
  private initialized = false;
  private initDurationMs = 0;
  private nextHandle = 1;
  private docs = new Map<number, StoredTsDoc>();
  private totalOperations = 0;

  async initialize(): Promise<EngineInfo> {
    if (!this.initialized) {
      const t0 = performance.now();
      this.initialized = true;
      this.initDurationMs = Number((performance.now() - t0).toFixed(2));
    }
    return this.getInfo();
  }

  getInfo(): EngineInfo {
    return {
      id: 'typescript',
      name: 'ant-pdf-content-typescript',
      version: '1.1.0',
      capabilities: [
        'content-stream-tokenize',
        'content-stream-analyze',
        'content-stream-excise',
        'session-document-handles',
      ],
      initialized: this.initialized,
      initDurationMs: this.initDurationMs,
      usesWorker: false,
    };
  }

  async getMemoryStats(): Promise<EngineMemoryStats> {
    let storedStreamBytes = 0;
    for (const d of this.docs.values()) storedStreamBytes += d.bytes;
    return {
      engineId: 'typescript',
      openHandles: this.docs.size,
      storedStreamBytes,
      totalOperations: this.totalOperations,
    };
  }

  async openDocument(): Promise<number> {
    const handle = this.nextHandle++;
    this.docs.set(handle, { pages: new Map(), bytes: 0 });
    return handle;
  }

  async registerPageStream(
    handle: number,
    pageNumber: number,
    streamBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<number> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
    }
    const doc = this.docs.get(handle);
    if (!doc) {
      throw new EngineError('INVALID_HANDLE', 'typescript', `Invalid handle: ${handle}`);
    }
    const list = doc.pages.get(pageNumber) ?? [];
    const copy = new Uint8Array(streamBytes);
    list.push(copy);
    doc.pages.set(pageNumber, list);
    doc.bytes += copy.byteLength;
    return list.length - 1;
  }

  async clearPageStreams(handle: number, pageNumber: number): Promise<void> {
    const doc = this.docs.get(handle);
    if (!doc) return;
    const prev = doc.pages.get(pageNumber);
    if (prev) {
      for (const buf of prev) doc.bytes = Math.max(0, doc.bytes - buf.byteLength);
      doc.pages.delete(pageNumber);
    }
  }

  async closeDocument(handle: number): Promise<boolean> {
    return this.docs.delete(handle);
  }

  async analyzeStream(
    streamBytes: Uint8Array,
    options?: EngineOperationOptions,
  ): Promise<StreamAnalysisResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
    }
    this.totalOperations++;
    const t0 = performance.now();
    const latin1 = bytesToLatin1(streamBytes);
    const tokens = tokenizePdfContentStreamTs(latin1);

    const ctmStack: Mat6[] = [];
    let ctm: Mat6 = [1, 0, 0, 1, 0, 0];
    let inText = false;
    let tm: Mat6 = [1, 0, 0, 1, 0, 0];
    let tlm: Mat6 = [1, 0, 0, 1, 0, 0];
    let leading = 0;
    let fontSize = 12;
    let fontName: string | null = null;
    let renderMode = 0;
    let operands: StreamToken[] = [];

    let operatorCount = 0;
    let textObjectCount = 0;
    const textOperators: TextOperatorSpanInfo[] = [];
    const xobjectInvocations: XObjectInvocationInfo[] = [];
    let hasRotatedText = false;
    let hasInvisibleText = false;

    const numAt = (idx: number): number => operands[idx]?.numVal ?? 0;

    for (const tok of tokens) {
      if (tok.type !== 'operator') {
        operands.push(tok);
        continue;
      }
      operatorCount++;
      const op = tok.raw;
      if (op === 'q') ctmStack.push([...ctm]);
      else if (op === 'Q') ctm = ctmStack.pop() ?? [1, 0, 0, 1, 0, 0];
      else if (op === 'cm' && operands.length >= 6) {
        ctm = multiplyMat(ctm, [numAt(0), numAt(1), numAt(2), numAt(3), numAt(4), numAt(5)]);
      } else if (op === 'BT') {
        inText = true;
        textObjectCount++;
        tm = [1, 0, 0, 1, 0, 0];
        tlm = [1, 0, 0, 1, 0, 0];
      } else if (op === 'ET') {
        inText = false;
      } else if (op === 'Tf' && operands.length >= 2) {
        fontName = operands[operands.length - 2].raw;
        fontSize = Math.abs(operands[operands.length - 1].numVal ?? 12);
      } else if (op === 'Tr' && operands.length >= 1) {
        renderMode = Math.trunc(operands[operands.length - 1].numVal ?? 0);
      } else if (op === 'TL' && operands.length >= 1) {
        leading = numAt(0);
      } else if (inText && op === 'Tm' && operands.length >= 6) {
        tm = [numAt(0), numAt(1), numAt(2), numAt(3), numAt(4), numAt(5)];
        tlm = [...tm];
      } else if (inText && (op === 'Td' || op === 'TD') && operands.length >= 2) {
        const tx = numAt(0);
        const ty = numAt(1);
        if (op === 'TD') leading = -ty;
        tlm = multiplyMat(tlm, [1, 0, 0, 1, tx, ty]);
        tm = [...tlm];
      } else if (inText && op === 'T*') {
        tlm = multiplyMat(tlm, [1, 0, 0, 1, 0, -leading]);
        tm = [...tlm];
      } else if (op === 'Do' && operands.length >= 1) {
        const nameTok = operands[operands.length - 1];
        if (nameTok.type === 'name') {
          xobjectInvocations.push({
            resourceName: nameTok.raw,
            startByte: nameTok.start,
            endByte: tok.end,
            ctm: [...ctm],
          });
        }
      } else if (inText && (op === 'Tj' || op === 'TJ' || op === "'" || op === '"')) {
        if (op === "'" || op === '"') {
          tlm = multiplyMat(tlm, [1, 0, 0, 1, 0, -leading]);
          tm = [...tlm];
        }
        const trm = multiplyMat(ctm, tm);
        const [px, py] = applyMat(trm, 0, 0);
        const rot = (Math.atan2(trm[1], trm[0]) * 180) / Math.PI;
        if (Math.abs(rot) > 1) hasRotatedText = true;
        if (renderMode === 3) hasInvisibleText = true;
        textOperators.push({
          kind: op === 'Tj' ? 'tj' : op === 'TJ' ? 'tJ' : op === "'" ? 'singleQuote' : 'doubleQuote',
          startByte: operands[0]?.start ?? tok.start,
          endByte: tok.end,
          originX: px,
          originY: py,
          endX: px,
          endY: py,
          bbox: { minX: px, maxX: px, minY: py, maxY: py + fontSize },
          fontName,
          fontSize,
          rotationDeg: rot,
          renderMode,
          glyphCount: 0,
        });
      }
      operands = [];
    }

    return {
      engineUsed: 'typescript',
      durationMs: Number((performance.now() - t0).toFixed(3)),
      inputBytes: streamBytes.byteLength,
      tokenCount: tokens.length,
      operatorCount,
      textObjectCount,
      textOperators,
      xobjectInvocations,
      hasRotatedText,
      hasInvisibleText,
      warnings: [],
    };
  }

  async exciseStream(
    streamBytes: Uint8Array,
    targets: ContentExciseTarget[],
    options?: EngineOperationOptions,
  ): Promise<ContentExciseResult> {
    if (options?.signal?.aborted) {
      throw new EngineError('CANCELLED', 'typescript', 'Operation cancelled.');
    }
    this.totalOperations++;
    const t0 = performance.now();
    const legacyTargets: LegacyTargetExciseBox[] = targets.map((t) => ({
      ...t,
      excisedCount: 0,
    }));
    const latin1 = bytesToLatin1(streamBytes);
    const { rewritten, totalExcised, xobjectInvocations } = exciseTextOperatorsFromStreamTs(
      latin1,
      legacyTargets,
    );
    const rewrittenBytes = totalExcised > 0 ? latin1ToBytes(rewritten) : new Uint8Array(streamBytes);

    return {
      engineUsed: 'typescript',
      durationMs: Number((performance.now() - t0).toFixed(3)),
      transferOverheadMs: 0,
      rewrittenBytes,
      totalExcised,
      partialTjSplits: 0,
      targetOutcomes: legacyTargets.map((t) => ({
        blockId: t.blockId,
        excisedCount: t.excisedCount,
        partialTjSplits: 0,
      })),
      xobjectInvocations,
    };
  }

  async exciseRegisteredStream(
    handle: number,
    pageNumber: number,
    streamIndex: number,
    targets: ContentExciseTarget[],
    options?: EngineOperationOptions,
  ): Promise<ContentExciseResult> {
    const doc = this.docs.get(handle);
    const stream = doc?.pages.get(pageNumber)?.[streamIndex];
    if (!stream) {
      throw new EngineError(
        'INVALID_HANDLE',
        'typescript',
        `Missing registered stream (${handle}, page ${pageNumber}, index ${streamIndex}).`,
      );
    }
    return this.exciseStream(stream, targets, options);
  }

  async dispose(): Promise<void> {
    this.docs.clear();
  }
}
