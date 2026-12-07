import React, { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, EyeOff, ScanSearch, ShieldAlert, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  extractPageReadableText,
  extractPositionedTextItems,
  loadPdfFromBytes,
} from '../../core/pdf/pdfViewerEngine';
import {
  buildPhysicallyRedactedPdf,
  detectSensitiveDataOnPage,
  verifyRedactionBytesClean,
  type RedactionVerificationReport,
  type SensitiveFinding,
} from '../../core/pdf/pdfRedaction';
import type { OpenDocumentTab } from '../types';

interface RedactionDialogProps {
  open: boolean;
  activeTab: OpenDocumentTab | null;
  onClose: () => void;
  onOutputPdf: (bytes: Uint8Array, suggestedName: string, openInTab: boolean) => Promise<void>;
}

export const RedactionDialog: React.FC<RedactionDialogProps> = ({
  open,
  activeTab,
  onClose,
  onOutputPdf,
}) => {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const [customTermsInput, setCustomTermsInput] = useState('');
  const [findings, setFindings] = useState<SensitiveFinding[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [auditReport, setAuditReport] = useState<RedactionVerificationReport | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      setFindings([]);
      setSelectedIds(new Set());
      setAuditReport(null);
      setErrorMsg(null);
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleScan = async () => {
    if (!activeTab?.pdf) return;
    setBusy(true);
    setErrorMsg(null);
    setAuditReport(null);
    try {
      const customTerms = customTermsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const found: SensitiveFinding[] = [];
      for (let p = 1; p <= activeTab.pdf.numPages; p++) {
        const page = await activeTab.pdf.proxy.getPage(p);
        const { items, width, height } = await extractPositionedTextItems(page);
        found.push(...detectSensitiveDataOnPage(p, items, width, height, customTerms));
      }
      setFindings(found);
      setSelectedIds(new Set(found.map((f) => f.id)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApplyPhysicalRedaction = async () => {
    if (!activeTab?.pdf) return;
    const chosen = findings.filter((f) => selectedIds.has(f.id));
    if (chosen.length === 0) return;

    setBusy(true);
    setErrorMsg(null);
    try {
      // Group redaction boxes by page number
      const byPage = new Map<number, SensitiveFinding[]>();
      for (const f of chosen) {
        const list = byPage.get(f.pageNumber) ?? [];
        list.push(f);
        byPage.set(f.pageNumber, list);
      }

      const redactedBitmaps = new Map<number, Uint8Array>();

      // Physically render each targeted page to canvas & paint opaque black pixels directly over targets
      for (const [pageNum, pageFindings] of byPage.entries()) {
        const page = await activeTab.pdf.proxy.getPage(pageNum);
        const vp = page.getViewport({ scale: 2.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, viewport: vp }).promise;

        // Destroy original pixels beneath each redaction rectangle
        ctx.fillStyle = '#000000';
        for (const item of pageFindings) {
          ctx.fillRect(
            Math.floor(item.rect.x * canvas.width),
            Math.floor(item.rect.y * canvas.height),
            Math.ceil(item.rect.width * canvas.width),
            Math.ceil(item.rect.height * canvas.height),
          );
        }

        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
        canvas.width = 0;
        canvas.height = 0;
        if (blob) {
          redactedBitmaps.set(pageNum, new Uint8Array(await blob.arrayBuffer()));
        }
      }

      const redactedBytes = await buildPhysicallyRedactedPdf(activeTab.bytes, redactedBitmaps);

      // Post-redaction verification audit: re-open with PDF.js and confirm zero leaked strings
      const verifyLoaded = await loadPdfFromBytes(redactedBytes);
      let extractedAll = '';
      try {
        for (let p = 1; p <= verifyLoaded.numPages; p++) {
          extractedAll += `\n${await extractPageReadableText(verifyLoaded.proxy, p)}`;
        }
      } finally {
        await verifyLoaded.dispose();
      }

      const report = verifyRedactionBytesClean(
        redactedBytes,
        extractedAll,
        Array.from(new Set(chosen.map((c) => c.matchedText))),
        Array.from(byPage.keys()),
      );
      setAuditReport(report);

      const stem = activeTab.name.replace(/\.pdf$/i, '');
      await onOutputPdf(redactedBytes, `${stem}-redacted-verified.pdf`, true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog wide-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
      }}
    >
      <div className="dialog-head">
        <h1 id={titleId} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <EyeOff size={18} aria-hidden="true" /> {t.proTools.redactionTitle}
        </h1>
        <button type="button" className="btn-icon" aria-label={t.common.close} onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body">
        <div className="sidebar-card" style={{ borderColor: 'var(--warning)' }}>
          <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.5 }}>{t.proTools.redactionWarning}</p>
        </div>

        <label className="field-label">
          {t.proTools.customTermsPlaceholder}
          <input
            type="text"
            placeholder="örn. Ayşe Yılmaz, 10.5555/antpdf.2026.0142"
            value={customTermsInput}
            onChange={(e) => setCustomTermsInput(e.target.value)}
          />
        </label>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !activeTab?.pdf}
            onClick={() => void handleScan()}
          >
            <ScanSearch size={14} aria-hidden="true" /> {t.proTools.scanSensitiveBtn}
          </button>
          <button
            type="button"
            className="btn-pill"
            disabled={busy || selectedIds.size === 0}
            onClick={() => void handleApplyPhysicalRedaction()}
          >
            <EyeOff size={14} aria-hidden="true" /> {t.proTools.applyPhysicalRedaction} ({selectedIds.size})
          </button>
        </div>

        {errorMsg && (
          <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'rgba(220,38,38,0.12)', color: 'var(--danger)' }}>
            {errorMsg}
          </div>
        )}

        {auditReport && (
          <div
            className="sidebar-card"
            style={{ borderColor: auditReport.verifiedClean ? 'var(--success)' : 'var(--danger)' }}
          >
            <strong
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: auditReport.verifiedClean ? 'var(--success)' : 'var(--danger)',
              }}
            >
              {auditReport.verifiedClean ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
              {auditReport.verifiedClean
                ? t.proTools.redactionAuditPass
                : `${t.proTools.redactionAuditFail}: ${auditReport.leakedTerms.join(', ')}`}
            </strong>
          </div>
        )}

        <div style={{ maxBlockSize: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {findings.map((f) => (
            <label key={f.id} className="sidebar-card" style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
              <input
                type="checkbox"
                checked={selectedIds.has(f.id)}
                onChange={(e) => {
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(f.id);
                    else next.delete(f.id);
                    return next;
                  });
                }}
              />
              <span className="badge badge-warn">{f.category}</span>
              <span className="badge">
                {t.common.page} {f.pageNumber}
              </span>
              <strong style={{ fontFamily: 'var(--font-mono)' }}>{f.matchedText}</strong>
            </label>
          ))}
        </div>
      </div>
    </dialog>
  );
};
