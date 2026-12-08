import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportEditorToOdt } from '../../src/core/formats/extendedCodecs';
import { exportEditorToUdf } from '../../src/core/formats/udfCodec';
import { EngineError } from '../../src/engines/contracts/pdfContentEngine';
import type { ArchiveEngine } from '../../src/engines/contracts/archiveEngine';
import { archiveEngineRegistry } from '../../src/engines/archiveRegistry';
import { TypeScriptArchiveEngine } from '../../src/engines/typescript/tsArchiveEngine';
import { DirectWasmArchiveEngine } from '../../src/engines/wasm/wasmDirectArchiveAdapter';

describe('Candidate #04 — Binary Archive Security Guard & Extractor Parity (Rust/WASM vs JSZip)', () => {
  const tsEngine = new TypeScriptArchiveEngine();
  const rustEngine = new DirectWasmArchiveEngine();

  it('audits and extracts real ODT and Turkish UYAP (.udf) packages with 100% byte-for-byte parity', async () => {
    const sampleDoc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'İstanbul Akademik Raporu' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Işık Üniversitesi ve bilirkişi inceleme metni.' }] },
      ],
    };

    const odtBytes = await exportEditorToOdt(sampleDoc, 'İstanbul Raporu');
    const udfBytes = await exportEditorToUdf(sampleDoc);

    for (const [label, archiveBytes] of [
      ['ODT', odtBytes],
      ['UDF', udfBytes],
    ] as const) {
      const tsRes = await tsEngine.auditAndExtract(archiveBytes);
      const rustRes = await rustEngine.auditAndExtract(archiveBytes);

      expect(rustRes.engineUsed).toBe('rust-wasm');
      expect(rustRes.audit.verifiedDecompression).toBe(true);
      expect(rustRes.audit.entryCount, `${label} entryCount`).toBe(tsRes.audit.entryCount);
      expect(Array.from(rustRes.entries.keys()).sort()).toEqual(Array.from(tsRes.entries.keys()).sort());

      for (const [name, tsPayload] of tsRes.entries.entries()) {
        const rustPayload = rustRes.entries.get(name);
        expect(rustPayload, `${label} missing entry ${name}`).toBeDefined();
        expect(Array.from(rustPayload!)).toEqual(Array.from(tsPayload));
      }
    }
  });

  it('catches spoofed-header Zip Bombs AND XML <!ENTITY XXE bombs that bypass header-only JSZip checks', async () => {
    // 1. Build a real 3 MiB zero-filled Deflate ZIP (~3 KB compressed)
    const bombZip = new JSZip();
    bombZip.file('spoof.txt', new Uint8Array(3 * 1024 * 1024));
    const rawBomb = await bombZip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });

    // Tamper uncompressedSize in BOTH Local File Header (+22) and Central Directory (+24) to lie "64 bytes"!
    const spoofed = new Uint8Array(rawBomb);
    const dv = new DataView(spoofed.buffer);
    // Patch Local File Header uncompressedSize (offset 22)
    dv.setUint32(22, 64, true);
    // Locate EOCD & Central Directory offset
    const eocdOff = spoofed.length - 22;
    const cdOff = dv.getUint32(eocdOff + 16, true);
    dv.setUint32(cdOff + 24, 64, true);

    // Rust/WASM streaming Deflate auditor MUST catch the spoofed bomb with ZIP_BOMB!
    await expect(rustEngine.auditZip(spoofed)).rejects.toMatchObject({
      code: 'ZIP_BOMB',
    });

    // 2. XML <!ENTITY (Billion Laughs / XXE) inside content.xml
    const xxeZip = new JSZip();
    xxeZip.file('content.xml', '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol">]><doc/>');
    const xxeBytes = await xxeZip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    await expect(rustEngine.auditZip(xxeBytes)).rejects.toMatchObject({
      code: 'XML_ENTITY_BOMB',
    });
  });

  it('blocks path traversal and Zip Bombs WITHOUT silently falling back to JSZip', async () => {
    const travZip = new JSZip();
    travZip.file('../escape.txt', 'evil');
    const travBytes = await travZip.generateAsync({ type: 'uint8array' });

    archiveEngineRegistry.resetDefaultEngines();
    await expect(archiveEngineRegistry.auditZip(travBytes)).rejects.toThrow(/Unsafe archive entry path/i);
    expect(archiveEngineRegistry.getDiagnostics().fallbackCount).toBe(0);
  });

  it('executes Section 9 Controlled Fallback ONCE on recoverable WASM init fault', async () => {
    const validZip = new JSZip();
    validZip.file('hello.txt', 'Merhaba İstanbul');
    const bytes = await validZip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });

    let rustCalls = 0;
    const brokenRust: ArchiveEngine = {
      id: 'rust-wasm',
      initialize: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated archive WASM init failure', { recoverable: true });
      },
      getInfo: () => ({
        id: 'rust-wasm',
        name: 'broken-archive',
        version: '0.0.0',
        capabilities: [],
        initialized: false,
        initDurationMs: 0,
        usesWorker: false,
      }),
      auditZip: async () => {
        rustCalls++;
        throw new EngineError('WORKER_CRASHED', 'rust-wasm', 'Simulated archive worker crash', { recoverable: true });
      },
      auditAndExtract: async () => {
        rustCalls++;
        throw new EngineError('WORKER_CRASHED', 'rust-wasm', 'Simulated archive worker crash', { recoverable: true });
      },
      dispose: async () => {},
    };

    try {
      archiveEngineRegistry.setEnginesForTesting(brokenRust, tsEngine);
      const res = await archiveEngineRegistry.auditAndExtract(bytes);
      expect(rustCalls).toBe(1);
      expect(res.engineUsed).toBe('typescript');
      expect(res.fallbackReason).toContain('Simulated archive worker crash');
      expect(new TextDecoder().decode(res.entries.get('hello.txt'))).toBe('Merhaba İstanbul');
      expect(archiveEngineRegistry.getDiagnostics().fallbackCount).toBe(1);
    } finally {
      archiveEngineRegistry.resetDefaultEngines();
    }
  });
});
