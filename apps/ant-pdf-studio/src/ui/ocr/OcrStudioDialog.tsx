import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  FileDown,
  FileSearch,
  Pause,
  Play,
  ScanText,
  Square,
  Table as TableIcon,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  createOfflineOcrSession,
  createSearchablePdfFromOcr,
  createSearchablePdfFromScannedImage,
  type OcrLanguageCode,
  type OcrPageResult,
} from '../../core/ocr/ocrEngine';
import type { PreprocessOptions } from '../../core/ocr/imagePreprocess';
import { parsePageRange } from '../../core/pdf/pdfTools';
import { exportEditorToDocx } from '../../core/docx/docxCodec';
import { platformAdapter } from '../../platform/adapter';
import type { OpenDocumentTab } from '../types';

interface OcrStudioDialogProps {
  open: boolean;
  activeTab: OpenDocumentTab | null;
  onClose: () => void;
  onOutputSearchablePdf: (bytes: Uint8Array, suggestedName: string) => Promise<void>;
  onTransferText: (text: string, sourceDocName: string, pageNumber: number) => void;
  onTransferTable: (rows: string[][], sourceDocName: string, pageNumber: number) => void;
  onNotify: (msg: string) => void;
}

export const OcrStudioDialog: React.FC<OcrStudioDialogProps> = ({
  open,
  activeTab,
  onClose,
  onOutputSearchablePdf,
  onTransferText,
  onTransferTable,
  onNotify,
}) => {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const [language, setLanguage] = useState<OcrLanguageCode>('tur+eng');
  const [scope, setScope] = useState<'current' | 'range' | 'all' | 'image'>('current');
  const [rangeText, setRangeText] = useState('1-2');
  const [uploadedImage, setUploadedImage] = useState<{ name: string; mimeType: string; bytes: Uint8Array; url: string } | null>(null);

  const [preprocess, setPreprocess] = useState<PreprocessOptions>({
    grayscale: true,
    contrastEnhance: false,
    shadowReduce: false,
    denoise: false,
    binarize: false,
    autoDeskew: false,
  });

  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [results, setResults] = useState<OcrPageResult[]>([]);
  const [selectedResultIdx, setSelectedResultIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      setErrorMsg(null);
      if (!activeTab?.pdf) setScope('image');
      else setScope('current');
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, activeTab?.pdf]);

  useEffect(() => {
    return () => {
      if (uploadedImage?.url) URL.revokeObjectURL(uploadedImage.url);
    };
  }, [uploadedImage]);

  const waitWhilePaused = async () => {
    while (pausedRef.current && !cancelledRef.current) {
      await new Promise((r) => setTimeout(r, 150));
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadedImage?.url) URL.revokeObjectURL(uploadedImage.url);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const url = URL.createObjectURL(new Blob([bytes], { type: file.type || 'image/png' }));
    setUploadedImage({ name: file.name, mimeType: file.type || 'image/png', bytes, url });
    e.target.value = '';
  };

  const runOcr = async () => {
    setErrorMsg(null);
    setResults([]);
    setSelectedResultIdx(0);
    cancelledRef.current = false;
    pausedRef.current = false;
    setPaused(false);
    setRunning(true);
    setProgressPct(5);
    setProgressLabel(t.common.loading);

    let session: Awaited<ReturnType<typeof createOfflineOcrSession>> | null = null;

    try {
      session = await createOfflineOcrSession(language, {
        onProgress: (p, status) => {
          setProgressLabel(`${status} (${Math.round(p * 100)}%)`);
        },
      });

      if (scope === 'image') {
        if (!uploadedImage) {
          throw new Error('Select a PNG or JPEG image first.');
        }
        const img = new Image();
        await new Promise<void>((res, rej) => {
          img.onload = () => res();
          img.onerror = () => rej(new Error('Image decode failed.'));
          img.src = uploadedImage.url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0);

        const pageRes = await session.recognizeCanvas(canvas, 1, preprocess);
        if (!cancelledRef.current) {
          setResults([pageRes]);
          setProgressPct(100);
          setProgressLabel(t.common.ready);
        }
        return;
      }

      if (!activeTab?.pdf) {
        throw new Error(t.sidebar.noDocumentOpen);
      }

      const total = activeTab.pdf.numPages;
      const targetPages =
        scope === 'current'
          ? [activeTab.currentPage]
          : scope === 'all'
            ? Array.from({ length: total }, (_, i) => i + 1)
            : parsePageRange(rangeText, total);

      if (targetPages.length === 0) {
        throw new Error('No pages selected for OCR.');
      }

      const collected: OcrPageResult[] = [];
      for (let i = 0; i < targetPages.length; i++) {
        await waitWhilePaused();
        if (cancelledRef.current) break;

        const pageNum = targetPages[i];
        setProgressLabel(`${t.common.page} ${pageNum} (${i + 1}/${targetPages.length})`);
        setProgressPct(Math.round(((i + 0.15) / targetPages.length) * 100));

        const pdfPage = await activeTab.pdf.proxy.getPage(pageNum);
        const vp = pdfPage.getViewport({ scale: 2.5 }); // ~180 DPI crisp OCR raster
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const initCtx = canvas.getContext('2d');
        if (initCtx) {
          initCtx.fillStyle = '#ffffff';
          initCtx.fillRect(0, 0, canvas.width, canvas.height);
        }
        await pdfPage.render({ canvas, viewport: vp }).promise;

        const pageRes = await session.recognizeCanvas(canvas, pageNum, preprocess);
        // Release intermediate canvas bitmap immediately
        canvas.width = 0;
        canvas.height = 0;

        if (!cancelledRef.current) {
          collected.push(pageRes);
          setResults([...collected]);
          setProgressPct(Math.round(((i + 1) / targetPages.length) * 100));
        }
      }
      setProgressLabel(cancelledRef.current ? t.ocr.cancel : t.common.ready);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      if (session) {
        try {
          await session.terminate();
        } catch {
          // Ignore worker teardown error
        }
      }
      setRunning(false);
      setPaused(false);
    }
  };

  const activeResult = results[selectedResultIdx] ?? null;

  const updateCorrectedText = (nextText: string) => {
    setResults((prev) =>
      prev.map((item, idx) => (idx === selectedResultIdx ? { ...item, correctedText: nextText } : item)),
    );
  };

  const handleBuildSearchablePdf = async () => {
    if (results.length === 0) return;
    try {
      if (scope === 'image' && uploadedImage) {
        const bytes = await createSearchablePdfFromScannedImage(
          uploadedImage.bytes,
          uploadedImage.mimeType,
          results[0],
        );
        const stem = uploadedImage.name.replace(/\.[^.]+$/, '');
        await onOutputSearchablePdf(bytes, `${stem}-searchable.pdf`);
      } else if (activeTab?.pdf) {
        const bytes = await createSearchablePdfFromOcr(activeTab.bytes, results);
        const stem = activeTab.name.replace(/\.pdf$/i, '');
        await onOutputSearchablePdf(bytes, `${stem}-searchable-ocr.pdf`);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExportOcrDocx = async () => {
    if (results.length === 0) return;
    const paragraphs = results.flatMap((r) => [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: `${t.common.page} ${r.pageNumber}` }] },
      ...r.correctedText.split(/\n{2,}/).map((p) => ({
        type: 'paragraph',
        content: p.trim() ? [{ type: 'text', text: p.trim() }] : [],
      })),
    ]);
    const stem = (scope === 'image' ? uploadedImage?.name : activeTab?.name)?.replace(/\.[^.]+$/, '') || 'ocr-result';
    const { bytes } = await exportEditorToDocx({ type: 'doc', content: paragraphs }, `${stem} (OCR)`);
    await platformAdapter.saveBlob(
      new Blob([new Uint8Array(bytes)], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
      {
        suggestedName: `${stem}-ocr.docx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        extension: '.docx',
      },
    );
    onNotify(t.common.success);
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog wide-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        cancelledRef.current = true;
        onClose();
      }}
    >
      <div className="dialog-head">
        <h1 id={titleId} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <ScanText size={18} aria-hidden="true" /> {t.ocr.title}
        </h1>
        <button type="button" className="btn-icon" aria-label={t.common.close} onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body">
        <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>{t.ocr.subtitle}</p>

        {/* Configuration Row */}
        <div className="form-grid">
          <label className="field-label">
            {t.ocr.language}
            <select value={language} disabled={running} onChange={(e) => setLanguage(e.target.value as OcrLanguageCode)}>
              <option value="tur+eng">{t.ocr.langMixed}</option>
              <option value="tur">{t.ocr.langTur}</option>
              <option value="eng">{t.ocr.langEng}</option>
            </select>
          </label>

          <label className="field-label">
            {t.ocr.scope}
            <select
              value={scope}
              disabled={running}
              onChange={(e) => setScope(e.target.value as 'current' | 'range' | 'all' | 'image')}
            >
              {activeTab?.pdf && <option value="current">{t.ocr.scopeCurrent} ({activeTab.currentPage})</option>}
              {activeTab?.pdf && <option value="range">{t.ocr.scopeRange}</option>}
              {activeTab?.pdf && <option value="all">{t.ocr.scopeAll} ({activeTab.pdf.numPages})</option>}
              <option value="image">{t.ocr.scopeImage}</option>
            </select>
          </label>

          {scope === 'range' && activeTab?.pdf && (
            <label className="field-label">
              {t.pdfTools.splitRangeLabel}
              <input
                type="text"
                disabled={running}
                value={rangeText}
                onChange={(e) => setRangeText(e.target.value)}
              />
            </label>
          )}

          {scope === 'image' && (
            <label className="field-label">
              {t.ocr.scopeImage}
              <input type="file" accept="image/png,image/jpeg,image/webp" disabled={running} onChange={handleImagePick} />
            </label>
          )}
        </div>

        {/* Preprocessing Options */}
        <div className="sidebar-card">
          <strong style={{ fontSize: '12px' }}>{t.ocr.preprocessing}</strong>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '12px' }}>
            {([
              ['contrastEnhance', t.ocr.contrast],
              ['shadowReduce', t.ocr.shadowReduce],
              ['denoise', t.ocr.denoise],
              ['binarize', t.ocr.binarize],
              ['autoDeskew', t.ocr.autoDeskew],
            ] as Array<[keyof PreprocessOptions, string]>).map(([key, label]) => (
              <label key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <input
                  type="checkbox"
                  disabled={running}
                  checked={Boolean(preprocess[key])}
                  onChange={(e) => setPreprocess((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        {/* Action & Progress Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {!running ? (
            <button type="button" className="btn-primary" onClick={() => void runOcr()}>
              <ScanText size={15} aria-hidden="true" /> {t.ocr.startOcr}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn-pill"
                onClick={() => {
                  pausedRef.current = !pausedRef.current;
                  setPaused(pausedRef.current);
                }}
              >
                {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
                {paused ? t.ocr.resume : t.ocr.pause}
              </button>
              <button
                type="button"
                className="btn-pill"
                onClick={() => {
                  cancelledRef.current = true;
                  pausedRef.current = false;
                }}
              >
                <Square size={14} aria-hidden="true" /> {t.ocr.cancel}
              </button>
            </>
          )}
          {progressLabel && (
            <div style={{ flex: 1, minInlineSize: '180px' }}>
              <div style={{ fontSize: '11.5px', marginBottom: '3px' }}>{progressLabel}</div>
              <progress value={progressPct} max={100} style={{ width: '100%' }} />
            </div>
          )}
        </div>

        {errorMsg && (
          <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'rgba(220,38,38,0.12)', color: 'var(--danger)' }}>
            {errorMsg}
          </div>
        )}

        {/* OCR Verification & Confidence Editor */}
        {activeResult && (
          <div className="sidebar-card" style={{ gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {results.map((r, idx) => (
                  <button
                    key={r.pageNumber}
                    type="button"
                    className={idx === selectedResultIdx ? 'btn-primary' : 'btn-pill'}
                    onClick={() => setSelectedResultIdx(idx)}
                  >
                    {t.common.page} {r.pageNumber} ({r.averageConfidence}%)
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span className={`badge ${activeResult.averageConfidence >= 80 ? 'badge-ok' : 'badge-warn'}`}>
                  {t.ocr.confidenceLabel}: %{activeResult.averageConfidence}
                </span>
                {activeResult.estimatedSkewDeg !== 0 && (
                  <span className="badge">Deskew: {activeResult.estimatedSkewDeg}°</span>
                )}
              </div>
            </div>

            {activeResult.lowConfidenceCount > 0 && (
              <div style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--warning)', fontWeight: 600 }}>
                  <AlertTriangle size={14} aria-hidden="true" /> {activeResult.lowConfidenceCount} {t.ocr.lowConfidenceWarning}
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {activeResult.words
                    .filter((w) => w.lowConfidence)
                    .slice(0, 24)
                    .map((w, idx) => (
                      <span key={idx} className="badge badge-warn" title={`Confidence: ${w.confidence}%`}>
                        {w.text} ({w.confidence}%)
                      </span>
                    ))}
                </div>
              </div>
            )}

            <label className="field-label">
              {t.ocr.verifyEditorLabel}
              <textarea
                rows={8}
                value={activeResult.correctedText}
                onChange={(e) => updateCorrectedText(e.target.value)}
                style={{ padding: '8px', lineHeight: 1.5, resize: 'vertical' }}
              />
            </label>

            <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--text-muted)' }}>
              {t.ocr.verificationDisclaimer}
            </p>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn-primary" onClick={() => void handleBuildSearchablePdf()}>
                <FileSearch size={14} aria-hidden="true" /> {t.ocr.makeSearchablePdf}
              </button>
              <button
                type="button"
                className="btn-pill"
                onClick={() => {
                  const combined = results.map((r) => r.correctedText).join('\n\n');
                  onTransferText(
                    combined,
                    (scope === 'image' ? uploadedImage?.name : activeTab?.name) || 'OCR',
                    activeResult.pageNumber,
                  );
                  onClose();
                }}
              >
                <ArrowRight size={14} aria-hidden="true" /> {t.ocr.transferToEditor}
              </button>
              <button type="button" className="btn-pill" onClick={() => void handleExportOcrDocx()}>
                <FileDown size={14} aria-hidden="true" /> {t.ocr.exportDocx}
              </button>
              {activeResult.detectedTableRows.length >= 2 && (
                <button
                  type="button"
                  className="btn-pill"
                  onClick={() => {
                    onTransferTable(
                      activeResult.detectedTableRows,
                      (scope === 'image' ? uploadedImage?.name : activeTab?.name) || 'OCR',
                      activeResult.pageNumber,
                    );
                    onClose();
                  }}
                >
                  <TableIcon size={14} aria-hidden="true" /> {t.ocr.transferDetectedTable} (
                  {activeResult.detectedTableRows.length}×{activeResult.detectedTableRows[0]?.length ?? 1})
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
};
