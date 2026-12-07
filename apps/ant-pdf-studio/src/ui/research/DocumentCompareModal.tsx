import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Download, GitCompareArrows, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  compareDocumentTexts,
  exportComparisonReportMarkdown,
  type DocumentComparisonResult,
} from '../../core/research/documentCompare';
import { extractPageReadableText, loadPdfFromBytes } from '../../core/pdf/pdfViewerEngine';
import { importDocxEditable } from '../../core/docx/docxCodec';
import { exportEditorToPlainText } from '../../core/export/documentExporters';
import { formatRegistry } from '../../core/formats/registry';
import { platformAdapter } from '../../platform/adapter';
import type { WorkingDocumentRecord } from '../../core/storage/types';
import type { OpenDocumentTab } from '../types';

interface DocumentCompareModalProps {
  open: boolean;
  tabs: OpenDocumentTab[];
  workingDocs: WorkingDocumentRecord[];
  onClose: () => void;
  onTransferText: (text: string) => void;
  onNotify: (msg: string) => void;
}

async function extractTextFromFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const fmt = formatRegistry.detectFormat(file.name, bytes)?.id;

  if (fmt === 'pdf') {
    const loaded = await loadPdfFromBytes(bytes);
    try {
      const parts: string[] = [];
      for (let p = 1; p <= loaded.numPages; p++) {
        parts.push(await extractPageReadableText(loaded.proxy, p));
      }
      return parts.join('\n\n');
    } finally {
      await loaded.dispose();
    }
  }
  if (fmt === 'docx') {
    const buf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buf).set(bytes);
    const { html } = await importDocxEditable(buf);
    return html.replace(/<\/(p|h[1-6]|li|tr)>/gi, '\n').replace(/<[^>]+>/g, '').trim();
  }
  return new TextDecoder('utf-8').decode(bytes);
}

async function extractTextFromOpenTab(tab: OpenDocumentTab): Promise<string> {
  if (tab.pdf) {
    const parts: string[] = [];
    for (let p = 1; p <= tab.pdf.numPages; p++) {
      parts.push(await extractPageReadableText(tab.pdf.proxy, p));
    }
    return parts.join('\n\n');
  }
  return tab.previewText ?? '';
}

export const DocumentCompareModal: React.FC<DocumentCompareModalProps> = ({
  open,
  tabs,
  workingDocs,
  onClose,
  onTransferText,
  onNotify,
}) => {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const leftPaneRef = useRef<HTMLDivElement | null>(null);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);
  const syncingRef = useRef(false);

  const [leftDoc, setLeftDoc] = useState<{ name: string; text: string }>({ name: '', text: '' });
  const [rightDoc, setRightDoc] = useState<{ name: string; text: string }>({ name: '', text: '' });
  const [syncScroll, setSyncScroll] = useState(true);
  const [result, setResult] = useState<DocumentComparisonResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const loadPresetSource = async (side: 'left' | 'right', value: string) => {
    if (!value) return;
    setBusy(true);
    try {
      if (value.startsWith('tab:')) {
        const id = value.slice(4);
        const tab = tabs.find((tb) => tb.docId === id);
        if (tab) {
          const text = await extractTextFromOpenTab(tab);
          if (side === 'left') setLeftDoc({ name: tab.name, text });
          else setRightDoc({ name: tab.name, text });
        }
      } else if (value.startsWith('doc:')) {
        const id = value.slice(4);
        const doc = workingDocs.find((d) => d.id === id);
        if (doc) {
          const text = exportEditorToPlainText(doc.content);
          if (side === 'left') setLeftDoc({ name: doc.title, text });
          else setRightDoc({ name: doc.title, text });
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFileLoad = async (side: 'left' | 'right', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await extractTextFromFile(file);
      if (side === 'left') setLeftDoc({ name: file.name, text });
      else setRightDoc({ name: file.name, text });
    } catch (err) {
      onNotify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const runDiff = () => {
    if (!leftDoc.text && !rightDoc.text) return;
    setResult(
      compareDocumentTexts(
        leftDoc.name || t.researchSuite.leftDocument,
        leftDoc.text,
        rightDoc.name || t.researchSuite.rightDocument,
        rightDoc.text,
      ),
    );
  };

  const handlePaneScroll = (source: 'left' | 'right') => () => {
    if (!syncScroll || syncingRef.current) return;
    const src = source === 'left' ? leftPaneRef.current : rightPaneRef.current;
    const dst = source === 'left' ? rightPaneRef.current : leftPaneRef.current;
    if (!src || !dst) return;
    syncingRef.current = true;
    const ratio = src.scrollTop / Math.max(1, src.scrollHeight - src.clientHeight);
    dst.scrollTop = ratio * Math.max(0, dst.scrollHeight - dst.clientHeight);
    requestAnimationFrame(() => {
      syncingRef.current = false;
    });
  };

  const handleExportReport = async () => {
    if (!result) return;
    const md = exportComparisonReportMarkdown(result);
    await platformAdapter.saveBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), {
      suggestedName: 'document-comparison-report.md',
      mimeType: 'text/markdown',
      extension: '.md',
    });
    onNotify(t.common.success);
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog fullscreen-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
      }}
    >
      <div className="dialog-head">
        <h1 id={titleId} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <GitCompareArrows size={18} aria-hidden="true" /> {t.researchSuite.compareTitle}
        </h1>
        <button type="button" className="btn-icon" aria-label={t.common.close} onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body" style={{ flex: 1, minBlockSize: 0 }}>
        {/* Document Source Selectors */}
        <div className="form-grid">
          <div className="sidebar-card">
            <strong>{t.researchSuite.leftDocument}: {leftDoc.name || '—'}</strong>
            <select defaultValue="" onChange={(e) => void loadPresetSource('left', e.target.value)}>
              <option value="">Select open PDF / Editor draft...</option>
              {tabs.map((tb) => (
                <option key={tb.docId} value={`tab:${tb.docId}`}>
                  [Tab] {tb.name}
                </option>
              ))}
              {workingDocs.map((d) => (
                <option key={d.id} value={`doc:${d.id}`}>
                  [Editor] {d.title}
                </option>
              ))}
            </select>
            <label className="btn-pill" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}>
              {t.researchSuite.loadFile}
              <input type="file" accept=".pdf,.docx,.md,.txt" hidden onChange={(e) => void handleFileLoad('left', e)} />
            </label>
          </div>

          <div className="sidebar-card">
            <strong>{t.researchSuite.rightDocument}: {rightDoc.name || '—'}</strong>
            <select defaultValue="" onChange={(e) => void loadPresetSource('right', e.target.value)}>
              <option value="">Select open PDF / Editor draft...</option>
              {tabs.map((tb) => (
                <option key={tb.docId} value={`tab:${tb.docId}`}>
                  [Tab] {tb.name}
                </option>
              ))}
              {workingDocs.map((d) => (
                <option key={d.id} value={`doc:${d.id}`}>
                  [Editor] {d.title}
                </option>
              ))}
            </select>
            <label className="btn-pill" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}>
              {t.researchSuite.loadFile}
              <input type="file" accept=".pdf,.docx,.md,.txt" hidden onChange={(e) => void handleFileLoad('right', e)} />
            </label>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn-primary" disabled={busy || (!leftDoc.text && !rightDoc.text)} onClick={runDiff}>
            <GitCompareArrows size={14} aria-hidden="true" /> {t.researchSuite.runCompare}
          </button>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <input type="checkbox" checked={syncScroll} onChange={(e) => setSyncScroll(e.target.checked)} />
            {t.researchSuite.syncScroll}
          </label>
          {result && (
            <>
              <span className="badge">{t.researchSuite.similarity}: %{result.stats.similarityPercent}</span>
              <span className="badge badge-ok">+{result.stats.addedWords} {t.researchSuite.addedWords}</span>
              <span className="badge badge-warn">-{result.stats.removedWords} {t.researchSuite.removedWords}</span>
              <button type="button" className="btn-pill" onClick={() => void handleExportReport()}>
                <Download size={12} aria-hidden="true" /> {t.researchSuite.exportReport}
              </button>
              <button
                type="button"
                className="btn-pill"
                onClick={() => {
                  const sel = window.getSelection()?.toString().trim();
                  onTransferText(sel || rightDoc.text);
                  onNotify(t.common.success);
                }}
              >
                <ArrowRight size={12} aria-hidden="true" /> {t.selectionMenu.transferToEditor}
              </button>
            </>
          )}
        </div>

        {/* Side-by-Side Synchronized Diff View */}
        {result && (
          <div className="compare-grid">
            <div ref={leftPaneRef} className="compare-pane" onScroll={handlePaneScroll('left')}>
              <div className="compare-pane-head">{result.leftName}</div>
              <div className="compare-pane-body">
                {result.wordSegments
                  .filter((s) => s.kind !== 'added')
                  .map((seg, i) => (
                    <span key={i} className={seg.kind === 'removed' ? 'diff-removed' : undefined}>
                      {seg.value}
                    </span>
                  ))}
              </div>
            </div>
            <div ref={rightPaneRef} className="compare-pane" onScroll={handlePaneScroll('right')}>
              <div className="compare-pane-head">{result.rightName}</div>
              <div className="compare-pane-body">
                {result.wordSegments
                  .filter((s) => s.kind !== 'removed')
                  .map((seg, i) => (
                    <span key={i} className={seg.kind === 'added' ? 'diff-added' : undefined}>
                      {seg.value}
                    </span>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
};
