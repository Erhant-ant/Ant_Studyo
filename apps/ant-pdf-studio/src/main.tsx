import React from 'react';
import { createRoot } from 'react-dom/client';
import './ui/styles/studio.css';
import { StudioApp } from './ui/StudioApp';

// Local-only benchmark harness activated strictly via `?bench=1` (zero production startup cost).
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('bench') === '1') {
  void (async () => {
    const [tsMod, directMod, workerMod, regMod, editMod, toolsMod, tsOpsMod, directOpsMod, workerOpsMod, opsRegMod, pdfLibMod] =
      await Promise.all([
        import('./engines/typescript/tsPdfContentEngine'),
        import('./engines/wasm/wasmDirectAdapter'),
        import('./engines/wasm/wasmPdfContentEngine'),
        import('./engines/engineRegistry'),
        import('./core/pdf/pdfContentEditor'),
        import('./core/pdf/pdfTools'),
        import('./engines/typescript/tsPdfOperationsEngine'),
        import('./engines/wasm/wasmDirectOperationsAdapter'),
        import('./engines/wasm/wasmPdfOperationsEngine'),
        import('./engines/operationsRegistry'),
        import('pdf-lib'),
      ]);
    (window as unknown as Record<string, unknown>).__ANT_ENGINE_BENCH__ = {
      TypeScriptPdfContentEngine: tsMod.TypeScriptPdfContentEngine,
      DirectWasmPdfContentEngine: directMod.DirectWasmPdfContentEngine,
      WasmPdfContentEngine: workerMod.WasmPdfContentEngine,
      TypeScriptPdfOperationsEngine: tsOpsMod.TypeScriptPdfOperationsEngine,
      DirectWasmPdfOperationsEngine: directOpsMod.DirectWasmPdfOperationsEngine,
      WasmPdfOperationsEngine: workerOpsMod.WasmPdfOperationsEngine,
      latin1ToBytes: tsMod.latin1ToBytes,
      bytesToLatin1: tsMod.bytesToLatin1,
      pdfEngineRegistry: regMod.pdfEngineRegistry,
      pdfOperationsRegistry: opsRegMod.pdfOperationsRegistry,
      applyPdfContentEdits: editMod.applyPdfContentEdits,
      generateSampleAcademicPdf: toolsMod.generateSampleAcademicPdf,
      PDFDocument: pdfLibMod.PDFDocument,
      PageSizes: pdfLibMod.PageSizes,
      StandardFonts: pdfLibMod.StandardFonts,
    };
  })();
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <StudioApp />
    </React.StrictMode>,
  );
}
