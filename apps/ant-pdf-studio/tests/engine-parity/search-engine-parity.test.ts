import { describe, expect, it } from 'vitest';
import type { IndexedLocalDocument } from '../../src/core/storage/types';
import type { LocalSearchQueryOptions } from '../../src/core/search/localFolderIndexer';
import { EngineError } from '../../src/engines/contracts/pdfContentEngine';
import type { FullTextSearchEngine } from '../../src/engines/contracts/searchEngine';
import { searchEngineRegistry } from '../../src/engines/searchRegistry';
import { TypeScriptSearchEngine } from '../../src/engines/typescript/tsSearchEngine';
import { DirectWasmSearchEngine } from '../../src/engines/wasm/wasmDirectSearchAdapter';

function makeCorpus(): IndexedLocalDocument[] {
  return [
    {
      id: 'doc_1',
      workspaceId: 'ws_1',
      folderLabel: 'Akademik',
      fileName: 'istanbul-raporu.pdf',
      relativePath: 'Akademik/istanbul-raporu.pdf',
      formatId: 'pdf',
      title: 'İstanbul Akademik Raporu',
      author: 'Ayşe Yılmaz',
      fileSize: 24000,
      lastModified: 1700000001000,
      pageCount: 2,
      pages: [
        {
          pageNumber: 1,
          text: 'İstanbul Üniversitesi ile Işık Üniversitesi ortak bir araştırma ve araştırmacılar incelemesi yürüttü.',
        },
        {
          pageNumber: 2,
          text: 'Bilirkişi raporu ve İSTANBUL değerlendirme sonuçları bu bölümde özetlenmiştir.',
        },
      ],
      fullText:
        'İstanbul Üniversitesi ile Işık Üniversitesi ortak bir araştırma ve araştırmacılar incelemesi yürüttü.\n\nBilirkişi raporu ve İSTANBUL değerlendirme sonuçları bu bölümde özetlenmiştir.',
      indexedAt: 1700000001000,
    },
    {
      id: 'doc_2',
      workspaceId: 'ws_1',
      folderLabel: 'Akademik',
      fileName: 'notes.md',
      relativePath: 'Akademik/notes.md',
      formatId: 'markdown',
      title: 'Qualitative Research Notes',
      author: 'John Smith',
      fileSize: 8000,
      lastModified: 1700000002000,
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          text: 'Empirical RESEARCH methodology compares IŞIK and istanbul notes across archives.',
        },
      ],
      fullText: 'Empirical RESEARCH methodology compares IŞIK and istanbul notes across archives.',
      indexedAt: 1700000002000,
    },
    {
      id: 'doc_3',
      workspaceId: 'ws_1',
      folderLabel: 'Akademik',
      fileName: 'dilekce.udf',
      relativePath: 'Akademik/dilekce.udf',
      formatId: 'udf',
      title: 'UYAP Bilirkişi Dilekçesi',
      author: 'Mehmet Kaya',
      fileSize: 14000,
      lastModified: 1700000003000,
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          text: 'T.C. İstanbul Asliye Hukuk Mahkemesi bilirkişi raporu inceleme ve ıslah talebidir.',
        },
      ],
      fullText: 'T.C. İstanbul Asliye Hukuk Mahkemesi bilirkişi raporu inceleme ve ıslah talebidir.',
      indexedAt: 1700000003000,
    },
  ];
}

describe('Candidate #03 — Full-Text & Turkish Search Engine Parity (Rust/WASM vs TypeScript)', () => {
  const tsEngine = new TypeScriptSearchEngine();
  const rustEngine = new DirectWasmSearchEngine();

  const parityCases: Array<{ label: string; query: LocalSearchQueryOptions }> = [
    { label: 'Turkish I/İ folding ("istanbul")', query: { query: 'istanbul', turkishAware: true } },
    { label: 'Turkish dotless ı ("ışık")', query: { query: 'ışık', turkishAware: true } },
    { label: 'Turkish zero false-positive ("isik")', query: { query: 'isik', turkishAware: true } },
    { label: 'Non-Turkish folding ("işik")', query: { query: 'işik', turkishAware: false } },
    { label: 'Case-sensitive exact ("RESEARCH")', query: { query: 'RESEARCH', caseSensitive: true } },
    { label: 'Turkish Unicode whole-word ("araştırma")', query: { query: 'araştırma', wholeWord: true, turkishAware: true } },
    { label: 'Partial substring ("araştırma")', query: { query: 'araştırma', wholeWord: false, turkishAware: true } },
    { label: 'Author + fileType filter', query: { query: 'bilirkişi', authorFilter: 'yılmaz', fileType: 'pdf', turkishAware: true } },
    { label: 'Title-only Turkish search', query: { query: 'bilirkişi', titleOnly: true, turkishAware: true } },
    { label: 'Short 2-char whole-word ("ve")', query: { query: 've', wholeWord: true, turkishAware: true } },
    { label: 'Empty query with format filter', query: { query: '', fileType: 'udf', turkishAware: true } },
  ];

  it('produces 100% identical doc ranking, matchCount, page numbers, and snippets across all 11 query modes', async () => {
    const corpus = makeCorpus();
    await rustEngine.syncDocuments(corpus);

    for (const tc of parityCases) {
      const tsRes = await tsEngine.search(corpus, tc.query);
      const rustRes = await rustEngine.search(corpus, tc.query);

      expect(rustRes.engineUsed).toBe('rust-wasm');
      expect(tsRes.engineUsed).toBe('typescript');

      const normTs = tsRes.hits.map((h) => ({
        id: h.doc.id,
        matchCount: h.matchCount,
        snippets: h.snippets,
      }));
      const normRust = rustRes.hits.map((h) => ({
        id: h.doc.id,
        matchCount: h.matchCount,
        snippets: h.snippets,
      }));

      expect(normRust, `Mismatch in case: ${tc.label}`).toEqual(normTs);
    }

    await rustEngine.dispose();
  });

  it('handles incremental document additions, updates, removals, and clear cleanly', async () => {
    const engine = new DirectWasmSearchEngine();
    const corpus = makeCorpus();

    const s1 = await engine.syncDocuments(corpus.slice(0, 2));
    expect(s1.documentCount).toBe(2);
    expect((await engine.search(corpus.slice(0, 2), { query: 'ıslah', turkishAware: true })).hits).toHaveLength(0);

    // Incrementally add doc_3
    const s2 = await engine.syncDocuments(corpus);
    expect(s2.documentCount).toBe(3);
    const hit3 = await engine.search(corpus, { query: 'ıslah', turkishAware: true });
    expect(hit3.hits).toHaveLength(1);
    expect(hit3.hits[0]!.doc.id).toBe('doc_3');

    // Remove doc_3 via updated list
    const shrunk = corpus.slice(0, 2);
    const s3 = await engine.syncDocuments(shrunk);
    expect(s3.documentCount).toBe(2);
    expect((await engine.search(shrunk, { query: 'ıslah', turkishAware: true })).hits).toHaveLength(0);

    await engine.clear();
    await engine.dispose();
  });

  it('enforces query length DoS limits without silent fallback AND executes Section 9 Controlled Fallback on init fault', async () => {
    const corpus = makeCorpus();

    // Oversized query (>512 chars) rejected with EngineError (INPUT_TOO_LARGE), ZERO fallback
    searchEngineRegistry.resetDefaultEngines();
    await expect(
      searchEngineRegistry.search(corpus, { query: 'a'.repeat(700), turkishAware: true }),
    ).rejects.toThrow(EngineError);
    expect(searchEngineRegistry.getDiagnostics().fallbackCount).toBe(0);

    // Recoverable WASM init failure invokes single-pass controlled fallback to TS
    let rustCalls = 0;
    const failingRust: FullTextSearchEngine = {
      id: 'rust-wasm',
      initialize: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated search WASM init failure', { recoverable: true });
      },
      getInfo: () => ({
        id: 'rust-wasm',
        name: 'broken-search',
        version: '0.0.0',
        capabilities: [],
        initialized: false,
        initDurationMs: 0,
        usesWorker: false,
      }),
      syncDocuments: async () => {
        throw new EngineError('INIT_FAILED', 'rust-wasm', 'Simulated search WASM init failure', { recoverable: true });
      },
      search: async () => {
        rustCalls++;
        throw new EngineError('WORKER_CRASHED', 'rust-wasm', 'Simulated search worker crash', { recoverable: true });
      },
      clear: async () => {},
      dispose: async () => {},
    };

    try {
      searchEngineRegistry.setEnginesForTesting(failingRust, tsEngine);
      const res = await searchEngineRegistry.search(corpus, { query: 'istanbul', turkishAware: true });
      expect(rustCalls).toBe(1);
      expect(res.engineUsed).toBe('typescript');
      expect(res.fallbackReason).toContain('Simulated search worker crash');
      expect(res.hits).toHaveLength(3);
      expect(searchEngineRegistry.getDiagnostics().fallbackCount).toBe(1);
    } finally {
      searchEngineRegistry.resetDefaultEngines();
    }
  });
});
