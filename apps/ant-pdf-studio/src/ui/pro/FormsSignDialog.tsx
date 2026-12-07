import React, { useEffect, useId, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSignature,
  PenTool,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  addFormFieldsToPdf,
  exportFormFieldsToCsv,
  fillPdfFormFields,
  inspectPdfFormFields,
  type NewFormFieldSpec,
  type PdfFormFieldDescriptor,
} from '../../core/pdf/pdfForms';
import {
  applyVisualSignatureToPdf,
  signPdfWithCryptographicSeal,
  verifyPdfCryptographicSeal,
  type CryptographicIntegrityEnvelope,
  type SignatureVerificationResult,
} from '../../core/pdf/pdfSignatures';
import { platformAdapter } from '../../platform/adapter';
import type { OpenDocumentTab } from '../types';

interface FormsSignDialogProps {
  open: boolean;
  activeTab: OpenDocumentTab | null;
  onClose: () => void;
  onOutputPdf: (bytes: Uint8Array, suggestedName: string, openInTab: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const FormsSignDialog: React.FC<FormsSignDialogProps> = ({
  open,
  activeTab,
  onClose,
  onOutputPdf,
  onNotify,
}) => {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [tab, setTab] = useState<'fill' | 'create' | 'visual-sign' | 'crypto-seal'>('fill');
  const [fields, setFields] = useState<PdfFormFieldDescriptor[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, string | boolean>>({});
  const [flattenOnSave, setFlattenOnSave] = useState(false);

  // Form creator builder list
  const [newFields, setNewFields] = useState<NewFormFieldSpec[]>([
    { name: 'full_name', label: 'Ad Soyad / Full Name', kind: 'text', pageNumber: 1, x: 54, y: 720, width: 240, height: 24, required: true },
    { name: 'date_field', label: 'Tarih / Date', kind: 'date', pageNumber: 1, x: 320, y: 720, width: 150, height: 24, required: false },
    { name: 'approval_box', label: 'Onaylıyorum / Approved', kind: 'checkbox', pageNumber: 1, x: 54, y: 665, width: 18, height: 18, required: true },
  ]);

  // Visual signature state
  const [signerName, setSignerName] = useState('');
  const [sigMode, setSigMode] = useState<'draw' | 'image' | 'text'>('draw');
  const [sigPage, setSigPage] = useState(1);
  const [uploadedSigPng, setUploadedSigPng] = useState<Uint8Array | null>(null);
  const drawingRef = useRef(false);
  const hasDrawnRef = useRef(false);

  // Crypto seal verification result
  const [verifyResult, setVerifyResult] = useState<SignatureVerificationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      setTab('fill');
      setErrorMsg(null);
      setVerifyResult(null);
      if (activeTab?.pdf) {
        setSigPage(activeTab.currentPage);
        void inspectPdfFormFields(activeTab.bytes).then((found) => {
          setFields(found);
          const init: Record<string, string | boolean> = {};
          for (const f of found) init[f.name] = f.value;
          setFieldValues(init);
        });
      } else {
        setFields([]);
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, activeTab]);

  const stem = activeTab?.name.replace(/\.pdf$/i, '') || 'form-document';

  const clearCanvas = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    hasDrawnRef.current = false;
  };

  const handleSigPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    hasDrawnRef.current = true;
    ctx.strokeStyle = '#0f296b';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handleSigPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !sigCanvasRef.current) return;
    const rect = sigCanvasRef.current.getBoundingClientRect();
    const ctx = sigCanvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const handleSaveFilledForm = async () => {
    if (!activeTab?.pdf) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const { bytes, missingRequired } = await fillPdfFormFields(activeTab.bytes, fieldValues, {
        flatten: flattenOnSave,
        validateRequired: true,
      });
      if (missingRequired.length > 0) {
        setErrorMsg(`Required fields missing: ${missingRequired.join(', ')}`);
        return;
      }
      await onOutputPdf(bytes, `${stem}-${flattenOnSave ? 'flattened' : 'filled'}.pdf`, true);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApplyVisualSignature = async () => {
    if (!activeTab?.pdf) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      let imagePngBytes: Uint8Array | undefined;
      if (sigMode === 'draw' && sigCanvasRef.current && hasDrawnRef.current) {
        const blob = await new Promise<Blob | null>((res) => sigCanvasRef.current?.toBlob(res, 'image/png'));
        if (blob) imagePngBytes = new Uint8Array(await blob.arrayBuffer());
      } else if (sigMode === 'image' && uploadedSigPng) {
        imagePngBytes = uploadedSigPng;
      }

      const out = await applyVisualSignatureToPdf(activeTab.bytes, {
        pageNumber: sigPage,
        normX: 0.56,
        normY: 0.82,
        normWidth: 0.34,
        normHeight: 0.1,
        mode: imagePngBytes ? 'image' : 'text',
        imagePngBytes,
        signerName: signerName.trim() || 'Signer',
      });
      await onOutputPdf(out, `${stem}-signed-visual.pdf`, true);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateSeal = async () => {
    if (!activeTab?.pdf) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const envelope = await signPdfWithCryptographicSeal(
        activeTab.bytes,
        signerName.trim() || 'Local Signer',
        activeTab.name,
      );
      const json = JSON.stringify(envelope, null, 2);
      await platformAdapter.saveBlob(new Blob([json], { type: 'application/json;charset=utf-8' }), {
        suggestedName: `${stem}.ant-sig.json`,
        mimeType: 'application/json',
        extension: '.json',
      });
      onNotify(t.common.success);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySealFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeTab?.pdf) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const raw = await file.text();
      const envelope = JSON.parse(raw) as CryptographicIntegrityEnvelope;
      if (envelope.format !== 'ant-pdf-studio-ecdsa-seal-v1') {
        throw new Error('Unsupported signature envelope format.');
      }
      const res = await verifyPdfCryptographicSeal(activeTab.bytes, envelope);
      setVerifyResult(res);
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
          <FileSignature size={18} aria-hidden="true" /> {t.proTools.formsSignTitle}
        </h1>
        <button type="button" className="btn-icon" aria-label={t.common.close} onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {([
            ['fill', t.proTools.tabFillForm],
            ['create', t.proTools.tabCreateForm],
            ['visual-sign', t.proTools.tabVisualSign],
            ['crypto-seal', t.proTools.tabCryptoSeal],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? 'btn-primary' : 'btn-pill'}
              onClick={() => {
                setTab(id);
                setErrorMsg(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'rgba(220,38,38,0.12)', color: 'var(--danger)' }}>
            {errorMsg}
          </div>
        )}

        {/* 1. Fill & Flatten Existing AcroForm */}
        {tab === 'fill' && (
          <>
            {fields.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>{t.proTools.noFormFields}</p>
            ) : (
              <>
                <div className="form-grid">
                  {fields.map((f) => (
                    <label key={f.name} className="field-label">
                      <span>
                        {f.name} {f.required ? '*' : ''}
                      </span>
                      {f.kind === 'checkbox' ? (
                        <input
                          type="checkbox"
                          disabled={f.readOnly}
                          checked={Boolean(fieldValues[f.name])}
                          onChange={(e) => setFieldValues((prev) => ({ ...prev, [f.name]: e.target.checked }))}
                        />
                      ) : f.kind === 'dropdown' || f.kind === 'radio' || f.kind === 'option-list' ? (
                        <select
                          disabled={f.readOnly}
                          value={String(fieldValues[f.name] ?? '')}
                          onChange={(e) => setFieldValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                        >
                          <option value="">—</option>
                          {f.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          disabled={f.readOnly}
                          value={String(fieldValues[f.name] ?? '')}
                          onChange={(e) => setFieldValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                        />
                      )}
                    </label>
                  ))}
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input
                    type="checkbox"
                    checked={flattenOnSave}
                    onChange={(e) => setFlattenOnSave(e.target.checked)}
                  />
                  {t.proTools.flattenForm}
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-primary" disabled={busy} onClick={() => void handleSaveFilledForm()}>
                    {t.proTools.saveFilledForm}
                  </button>
                  <button
                    type="button"
                    className="btn-pill"
                    onClick={async () => {
                      const csv = exportFormFieldsToCsv(
                        fields.map((f) => ({ ...f, value: fieldValues[f.name] ?? f.value })),
                      );
                      await platformAdapter.saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), {
                        suggestedName: `${stem}-form-data.csv`,
                        mimeType: 'text/csv',
                        extension: '.csv',
                      });
                      onNotify(t.common.success);
                    }}
                  >
                    <Download size={13} aria-hidden="true" /> CSV
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* 2. Create Interactive PDF Form Fields */}
        {tab === 'create' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {newFields.map((nf, idx) => (
              <div key={idx} className="sidebar-card" style={{ gap: '6px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Field ID"
                    value={nf.name}
                    onChange={(e) =>
                      setNewFields((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                    }
                    style={{ width: '130px', padding: '4px 6px' }}
                  />
                  <input
                    type="text"
                    placeholder="Label"
                    value={nf.label}
                    onChange={(e) =>
                      setNewFields((prev) => prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                    }
                    style={{ flex: 1, padding: '4px 6px' }}
                  />
                  <select
                    value={nf.kind}
                    onChange={(e) =>
                      setNewFields((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, kind: e.target.value as NewFormFieldSpec['kind'] } : x)),
                      )
                    }
                  >
                    <option value="text">Text</option>
                    <option value="checkbox">Checkbox</option>
                    <option value="dropdown">Dropdown</option>
                    <option value="radio">Radio</option>
                    <option value="date">Date</option>
                    <option value="signature">Signature Box</option>
                  </select>
                  <label style={{ fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(nf.required)}
                      onChange={(e) =>
                        setNewFields((prev) => prev.map((x, i) => (i === idx ? { ...x, required: e.target.checked } : x)))
                      }
                    />
                    Req
                  </label>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={t.common.delete}
                    onClick={() => setNewFields((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn-pill"
                onClick={() =>
                  setNewFields((prev) => [
                    ...prev,
                    {
                      name: `field_${prev.length + 1}`,
                      label: `Alan ${prev.length + 1}`,
                      kind: 'text',
                      pageNumber: activeTab?.currentPage || 1,
                      x: 54,
                      y: Math.max(80, 620 - prev.length * 56),
                      width: 240,
                      height: 24,
                    },
                  ])
                }
              >
                <Plus size={13} aria-hidden="true" /> {t.proTools.addFormField}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={busy || newFields.length === 0}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const out = await addFormFieldsToPdf(activeTab?.pdf ? activeTab.bytes : null, newFields);
                    await onOutputPdf(out, `${stem}-acroform.pdf`, true);
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t.proTools.createFormPdf}
              </button>
            </div>
          </div>
        )}

        {/* 3. Visual Signature */}
        {tab === 'visual-sign' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--warning)' }}>{t.proTools.legalDistinctionNote}</p>
            <div className="form-grid">
              <label className="field-label">
                {t.proTools.signerNameLabel}
                <input type="text" value={signerName} onChange={(e) => setSignerName(e.target.value)} />
              </label>
              <label className="field-label">
                {t.common.page}
                <input
                  type="number"
                  min={1}
                  max={activeTab?.pdf?.numPages || 1}
                  value={sigPage}
                  onChange={(e) => setSigPage(Number(e.target.value) || 1)}
                />
              </label>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              {(['draw', 'image', 'text'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={sigMode === m ? 'btn-primary' : 'btn-pill'}
                  onClick={() => setSigMode(m)}
                >
                  {m.toUpperCase()}
                </button>
              ))}
            </div>

            {sigMode === 'draw' && (
              <div>
                <canvas
                  ref={sigCanvasRef}
                  width={460}
                  height={130}
                  style={{
                    border: '1px dashed var(--border-strong)',
                    borderRadius: '6px',
                    background: '#ffffff',
                    touchAction: 'none',
                    cursor: 'crosshair',
                  }}
                  onPointerDown={handleSigPointerDown}
                  onPointerMove={handleSigPointerMove}
                  onPointerUp={() => {
                    drawingRef.current = false;
                  }}
                />
                <div style={{ marginTop: '4px' }}>
                  <button type="button" className="btn-pill" onClick={clearCanvas}>
                    {t.proTools.clearSignaturePad}
                  </button>
                </div>
              </div>
            )}

            {sigMode === 'image' && (
              <input
                type="file"
                accept="image/png"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setUploadedSigPng(new Uint8Array(await f.arrayBuffer()));
                }}
              />
            )}

            <button
              type="button"
              className="btn-primary"
              disabled={busy || !activeTab?.pdf}
              onClick={() => void handleApplyVisualSignature()}
            >
              <PenTool size={14} aria-hidden="true" /> {t.proTools.applyVisualSignature}
            </button>
          </div>
        )}

        {/* 4. Cryptographic Integrity Seal & Tamper Detector */}
        {tab === 'crypto-seal' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div className="sidebar-card" style={{ borderColor: 'var(--warning)' }}>
              <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.5 }}>{t.proTools.legalDistinctionNote}</p>
            </div>

            <label className="field-label">
              {t.proTools.signerNameLabel}
              <input type="text" value={signerName} onChange={(e) => setSignerName(e.target.value)} />
            </label>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                disabled={busy || !activeTab?.pdf}
                onClick={() => void handleGenerateSeal()}
              >
                <ShieldCheck size={14} aria-hidden="true" /> {t.proTools.generateCryptoSeal}
              </button>
              <label className="btn-pill" style={{ cursor: 'pointer' }}>
                {t.proTools.verifyCryptoSeal}
                <input type="file" accept=".json" hidden onChange={(e) => void handleVerifySealFile(e)} />
              </label>
            </div>

            {verifyResult && (
              <div
                className="sidebar-card"
                style={{ borderColor: verifyResult.valid ? 'var(--success)' : 'var(--danger)' }}
              >
                <strong
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: verifyResult.valid ? 'var(--success)' : 'var(--danger)',
                  }}
                >
                  {verifyResult.valid ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
                  {verifyResult.valid ? t.proTools.sealVerifiedOk : t.proTools.sealTamperedFail}
                </strong>
                <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>
                  SHA-256: {verifyResult.computedSha256Hex}
                </div>
                <div style={{ fontSize: '12px' }}>
                  {verifyResult.signerName} · {verifyResult.signedAt} ({verifyResult.algorithm})
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
};
