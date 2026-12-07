import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  runBatchQueue,
  type BatchJobItem,
  type BatchOperationKind,
} from '../../core/batch/batchQueue';
import { createId } from '../../core/storage/workspaceStore';
import { platformAdapter } from '../../platform/adapter';

interface BatchManagerDialogProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const BatchManagerDialog: React.FC<BatchManagerDialogProps> = ({
  open,
  onClose,
  onNotify,
}) => {
  const { t, locale } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const [jobs, setJobs] = useState<BatchJobItem[]>([]);
  const [operation, setOperation] = useState<BatchOperationKind>('sanitize-metadata');
  const [concurrency, setConcurrency] = useState(2);
  const [watermarkText, setWatermarkText] = useState('TASLAK');
  const [renamePattern, setRenamePattern] = useState('{index}_{name}_clean');
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleAddFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    const added: BatchJobItem[] = [];
    for (const f of files) {
      added.push({
        id: createId('job'),
        fileName: f.name,
        bytes: new Uint8Array(await f.arrayBuffer()),
        status: 'pending',
        progress: 0,
      });
    }
    setJobs((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const moveJob = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= jobs.length) return;
    setJobs((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleStart = async () => {
    if (jobs.length === 0) return;
    setRunning(true);
    setPaused(false);
    pausedRef.current = false;
    cancelledRef.current = false;

    try {
      const { jobs: finished, outputZipBytes, mergedPdfBytes } = await runBatchQueue(jobs, {
        operation,
        concurrency,
        watermarkText,
        renamePattern,
        includePageNumbers: true,
        locale,
        onUpdate: setJobs,
        isPaused: () => pausedRef.current,
        isCancelled: () => cancelledRef.current,
      });
      setJobs(finished);

      if (mergedPdfBytes) {
        await platformAdapter.saveBlob(new Blob([new Uint8Array(mergedPdfBytes)], { type: 'application/pdf' }), {
          suggestedName: 'batch-merged.pdf',
          mimeType: 'application/pdf',
          extension: '.pdf',
        });
        onNotify(t.common.success);
      } else if (outputZipBytes) {
        await platformAdapter.saveBlob(new Blob([new Uint8Array(outputZipBytes)], { type: 'application/zip' }), {
          suggestedName: `batch-${operation}-outputs.zip`,
          mimeType: 'application/zip',
          extension: '.zip',
        });
        onNotify(t.common.success);
      }
    } finally {
      setRunning(false);
      setPaused(false);
    }
  };

  const retryFailed = () => {
    setJobs((prev) =>
      prev.map((j) =>
        j.status === 'failed' || j.status === 'cancelled'
          ? { ...j, status: 'pending', progress: 0, error: undefined }
          : j,
      ),
    );
  };

  const completedCount = jobs.filter((j) => j.status === 'completed').length;
  const failedCount = jobs.filter((j) => j.status === 'failed').length;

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
          <Layers size={18} aria-hidden="true" /> {t.proTools.batchTitle}
        </h1>
        <button type="button" className="btn-icon" aria-label={t.common.close} onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body">
        <div className="form-grid">
          <label className="field-label">
            {t.proTools.batchOperation}
            <select
              disabled={running}
              value={operation}
              onChange={(e) => setOperation(e.target.value as BatchOperationKind)}
            >
              <option value="sanitize-metadata">{t.menu.metadataSanitizer}</option>
              <option value="watermark">{t.menu.pdfWatermark}</option>
              <option value="page-numbers">{t.menu.pdfPageNumbers}</option>
              <option value="extract-text">Batch Text Extract (.txt)</option>
              <option value="merge-all">{t.menu.pdfMerge}</option>
              <option value="batch-rename">Batch Rename & Package (.zip)</option>
            </select>
          </label>

          <label className="field-label">
            {t.proTools.batchConcurrency}: {concurrency}
            <input
              type="range"
              min={1}
              max={4}
              disabled={running}
              value={concurrency}
              onChange={(e) => setConcurrency(Number(e.target.value))}
            />
          </label>
        </div>

        {operation === 'watermark' && (
          <label className="field-label">
            {t.pdfTools.watermarkText}
            <input type="text" value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} />
          </label>
        )}

        {operation === 'batch-rename' && (
          <label className="field-label">
            Rename Pattern ({'{index}'}, {'{name}'})
            <input type="text" value={renamePattern} onChange={(e) => setRenamePattern(e.target.value)} />
          </label>
        )}

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label className="btn-pill" style={{ cursor: 'pointer' }}>
            {t.proTools.batchAddPdfs}
            <input type="file" accept=".pdf,application/pdf" multiple hidden disabled={running} onChange={handleAddFiles} />
          </label>
          {!running ? (
            <button type="button" className="btn-primary" disabled={jobs.length === 0} onClick={() => void handleStart()}>
              {t.proTools.batchStart}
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
                {paused ? <Play size={13} /> : <Pause size={13} />}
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
                <Square size={13} /> {t.ocr.cancel}
              </button>
            </>
          )}
          {failedCount > 0 && !running && (
            <button type="button" className="btn-pill" onClick={retryFailed}>
              <RotateCcw size={13} /> {t.proTools.batchRetryFailed}
            </button>
          )}
          <span style={{ marginInlineStart: 'auto', fontSize: '12px', fontWeight: 600 }}>
            {completedCount} / {jobs.length} · Failed: {failedCount}
          </span>
        </div>

        <div style={{ maxBlockSize: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {jobs.map((job, idx) => (
            <div key={job.id} className="sidebar-card" style={{ gap: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <strong>
                  {idx + 1}. {job.fileName}
                </strong>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span
                    className={`badge ${
                      job.status === 'completed'
                        ? 'badge-ok'
                        : job.status === 'failed'
                          ? 'badge-warn'
                          : ''
                    }`}
                  >
                    {job.status} ({job.progress}%)
                  </span>
                  {!running && (
                    <>
                      <button
                        type="button"
                        className="btn-icon"
                        disabled={idx === 0}
                        aria-label="Move up"
                        onClick={() => moveJob(idx, -1)}
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        disabled={idx === jobs.length - 1}
                        aria-label="Move down"
                        onClick={() => moveJob(idx, 1)}
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        aria-label={t.common.delete}
                        onClick={() => setJobs((prev) => prev.filter((x) => x.id !== job.id))}
                      >
                        <Trash2 size={12} />
                      </button>
                    </>
                  )}
                </div>
              </div>
              {job.error && <span style={{ fontSize: '11.5px', color: 'var(--danger)' }}>{job.error}</span>}
            </div>
          ))}
        </div>
      </div>
    </dialog>
  );
};
