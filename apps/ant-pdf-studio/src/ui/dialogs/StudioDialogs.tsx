import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  FilePlus,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { useI18n } from '../../i18n';
import {
  addHeaderFooterToPdf,
  addTextWatermarkToPdf,
  convertImagesToPdf,
  extractPdfPages,
  inspectPdfSecurity,
  mergePdfs,
  parsePageRange,
  rebuildPdfFromPagePlan,
  sanitizePdfMetadataAndActions,
  updatePdfMetadata,
  type PagePlanItem,
  type PdfSecurityAuditReport,
} from '../../core/pdf/pdfTools';
import {
  createTwoUpPdf,
  detectBlankAndDuplicatePages,
  splitBookSpreads,
  splitOddAndEvenPages,
  type PageAuditFinding,
} from '../../core/pdf/pdfAdvancedPages';
import { extractPageReadableText } from '../../core/pdf/pdfViewerEngine';
import type { ConversionReport } from '../../core/docx/docxCodec';
import type { SourceMetadata } from '../../core/storage/types';
import type { OpenDocumentTab } from '../types';

/**
 * Reusable accessible native <dialog> wrapper following Modern Web Guidance:
 * - Uses native showModal() (browser provides inert background, top layer, Esc & focus return)
 * - No redundant role="dialog" / aria-modal / custom focus traps
 * - Resets dialog.returnValue on close
 */
export const NativeModalDialog: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}> = ({ open, title, onClose, children, footer }) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
      }}
    >
      <div className="dialog-head">
        <h1 id={titleId}>{title}</h1>
        <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
      {footer && <div className="dialog-foot">{footer}</div>}
    </dialog>
  );
};

export type PdfToolTab = 'merge' | 'split' | 'pages' | 'watermark' | 'headers' | 'images' | 'advanced';

export const PdfToolsDialog: React.FC<{
  open: boolean;
  initialTab: PdfToolTab;
  activeTab: OpenDocumentTab | null;
  onClose: () => void;
  onOutputPdf: (bytes: Uint8Array, suggestedName: string, openInTab: boolean) => Promise<void>;
}> = ({ open, initialTab, activeTab, onClose, onOutputPdf }) => {
  const { t, locale } = useI18n();
  const [toolTab, setToolTab] = useState<PdfToolTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Merge state
  const [mergeFiles, setMergeFiles] = useState<Array<{ name: string; bytes: Uint8Array }>>([]);
  // Split state
  const [splitRange, setSplitRange] = useState('1-2');
  // Page Manager plan
  const [pagePlan, setPagePlan] = useState<PagePlanItem[]>([]);
  // Watermark
  const [watermarkText, setWatermarkText] = useState('TASLAK · DRAFT');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.22);
  // Header/Footer
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('');
  const [includePageNums, setIncludePageNums] = useState(true);
  // Images to PDF
  const [imgFiles, setImgFiles] = useState<Array<{ name: string; mimeType: string; bytes: Uint8Array }>>([]);
  // Phase 3B Blank / Duplicate audit findings
  const [pageAudit, setPageAudit] = useState<PageAuditFinding[] | null>(null);

  useEffect(() => {
    setToolTab(initialTab);
    setErrorMsg(null);
    setPageAudit(null);
    if (activeTab?.pdf) {
      setPagePlan(
        Array.from({ length: activeTab.pdf.numPages }, (_, i) => ({
          sourcePage: i + 1,
          rotateDelta: 0,
        })),
      );
      setSplitRange(activeTab.pdf.numPages > 1 ? `1-${Math.min(2, activeTab.pdf.numPages)}` : '1');
    }
  }, [initialTab, activeTab?.docId, open]);

  const handleAddMergeFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    const loaded: Array<{ name: string; bytes: Uint8Array }> = [];
    for (const f of files) {
      loaded.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    }
    setMergeFiles((prev) => [...prev, ...loaded]);
    e.target.value = '';
  };

  const handleAddImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    const loaded: Array<{ name: string; mimeType: string; bytes: Uint8Array }> = [];
    for (const f of files) {
      loaded.push({ name: f.name, mimeType: f.type || 'image/png', bytes: new Uint8Array(await f.arrayBuffer()) });
    }
    setImgFiles((prev) => [...prev, ...loaded]);
    e.target.value = '';
  };

  const runTool = async (fn: () => Promise<{ bytes: Uint8Array; name: string }>) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const { bytes, name } = await fn();
      await onOutputPdf(bytes, name, true);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const baseStem = activeTab?.name.replace(/\.pdf$/i, '') || 'document';

  return (
    <NativeModalDialog open={open} title={t.pdfTools.title} onClose={onClose}>
      <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
        {t.pdfTools.nonDestructiveNote}
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
        {([
          ['merge', t.pdfTools.mergeTitle],
          ['split', t.pdfTools.splitTitle],
          ['pages', t.pdfTools.pageOpsTitle],
          ['watermark', t.pdfTools.watermarkTitle],
          ['headers', t.pdfTools.pageNumbersTitle],
          ['images', t.pdfTools.imagesToPdfTitle],
          ['advanced', t.proTools.advancedPagesTab],
        ] as Array<[PdfToolTab, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={toolTab === id ? 'btn-primary' : 'btn-pill'}
            onClick={() => {
              setToolTab(id);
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

      {/* Merge */}
      {toolTab === 'merge' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p style={{ margin: 0 }}>{t.pdfTools.mergeDesc}</p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {activeTab?.pdf && (
              <button
                type="button"
                className="btn-pill"
                onClick={() =>
                  setMergeFiles((prev) => [...prev, { name: activeTab.name, bytes: activeTab.bytes }])
                }
              >
                + {activeTab.name}
              </button>
            )}
            <label className="btn-pill" style={{ cursor: 'pointer' }}>
              {t.pdfTools.mergeAddFiles}
              <input type="file" accept=".pdf,application/pdf" multiple hidden onChange={handleAddMergeFiles} />
            </label>
          </div>
          {mergeFiles.map((f, idx) => (
            <div key={`${f.name}-${idx}`} className="sidebar-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>
                {idx + 1}. {f.name}
              </span>
              <button
                type="button"
                className="btn-icon"
                aria-label={t.common.delete}
                onClick={() => setMergeFiles((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn-primary"
            disabled={busy || mergeFiles.length < 2}
            onClick={() =>
              void runTool(async () => ({
                bytes: await mergePdfs(mergeFiles.map((m) => m.bytes)),
                name: 'merged-document.pdf',
              }))
            }
          >
            {t.pdfTools.mergeRun}
          </button>
        </div>
      )}

      {/* Split */}
      {toolTab === 'split' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {!activeTab?.pdf ? (
            <p>{t.sidebar.noDocumentOpen}</p>
          ) : (
            <>
              <label className="field-label">
                {t.pdfTools.splitRangeLabel} (1–{activeTab.pdf.numPages})
                <input
                  type="text"
                  value={splitRange}
                  placeholder={t.pdfTools.splitRangePlaceholder}
                  onChange={(e) => setSplitRange(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={() =>
                  void runTool(async () => {
                    const pages = parsePageRange(splitRange, activeTab.pdf!.numPages);
                    return {
                      bytes: await extractPdfPages(activeTab.bytes, pages),
                      name: `${baseStem}-extracted.pdf`,
                    };
                  })
                }
              >
                {t.pdfTools.splitRun}
              </button>
            </>
          )}
        </div>
      )}

      {/* Page Manager */}
      {toolTab === 'pages' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {!activeTab?.pdf ? (
            <p>{t.sidebar.noDocumentOpen}</p>
          ) : (
            <>
              <div style={{ maxBlockSize: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {pagePlan.map((item, idx) => (
                  <div
                    key={idx}
                    className="sidebar-card"
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span>
                      <strong>#{idx + 1}</strong>{' '}
                      {item.sourcePage === null
                        ? `[Blank ${item.blankSize ?? 'A4'}]`
                        : `${t.common.page} ${item.sourcePage}`}{' '}
                      {item.rotateDelta > 0 ? `(${item.rotateDelta}°)` : ''}
                    </span>
                    <div style={{ display: 'inline-flex', gap: '3px' }}>
                      <button
                        type="button"
                        className="btn-icon"
                        title={t.pdfTools.moveUp}
                        aria-label={t.pdfTools.moveUp}
                        disabled={idx === 0}
                        onClick={() =>
                          setPagePlan((prev) => {
                            const next = [...prev];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            return next;
                          })
                        }
                      >
                        <ArrowUp size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        title={t.pdfTools.moveDown}
                        aria-label={t.pdfTools.moveDown}
                        disabled={idx === pagePlan.length - 1}
                        onClick={() =>
                          setPagePlan((prev) => {
                            const next = [...prev];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            return next;
                          })
                        }
                      >
                        <ArrowDown size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        title={t.pdfTools.rotatePage}
                        aria-label={t.pdfTools.rotatePage}
                        onClick={() =>
                          setPagePlan((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, rotateDelta: ((p.rotateDelta + 90) % 360) as 0 | 90 | 180 | 270 } : p,
                            ),
                          )
                        }
                      >
                        <RotateCw size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        title={t.pdfTools.duplicatePage}
                        aria-label={t.pdfTools.duplicatePage}
                        onClick={() =>
                          setPagePlan((prev) => [...prev.slice(0, idx + 1), { ...item }, ...prev.slice(idx + 1)])
                        }
                      >
                        <Copy size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        title={t.pdfTools.insertBlankAfter}
                        aria-label={t.pdfTools.insertBlankAfter}
                        onClick={() =>
                          setPagePlan((prev) => [
                            ...prev.slice(0, idx + 1),
                            { sourcePage: null, rotateDelta: 0, blankSize: 'A4' },
                            ...prev.slice(idx + 1),
                          ])
                        }
                      >
                        <FilePlus size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        title={t.pdfTools.deletePage}
                        aria-label={t.pdfTools.deletePage}
                        disabled={pagePlan.length <= 1}
                        onClick={() => setPagePlan((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn-primary"
                disabled={busy || pagePlan.length === 0}
                onClick={() =>
                  void runTool(async () => ({
                    bytes: await rebuildPdfFromPagePlan(activeTab.bytes, pagePlan),
                    name: `${baseStem}-reorganized.pdf`,
                  }))
                }
              >
                {t.pdfTools.applyPageOps}
              </button>
            </>
          )}
        </div>
      )}

      {/* Watermark */}
      {toolTab === 'watermark' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {!activeTab?.pdf ? (
            <p>{t.sidebar.noDocumentOpen}</p>
          ) : (
            <>
              <label className="field-label">
                {t.pdfTools.watermarkText}
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                />
              </label>
              <label className="field-label">
                {t.pdfTools.watermarkOpacity}: {Math.round(watermarkOpacity * 100)}%
                <input
                  type="range"
                  min={0.08}
                  max={0.7}
                  step={0.02}
                  value={watermarkOpacity}
                  onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                className="btn-primary"
                disabled={busy || !watermarkText.trim()}
                onClick={() =>
                  void runTool(async () => ({
                    bytes: await addTextWatermarkToPdf(activeTab.bytes, {
                      text: watermarkText,
                      opacity: watermarkOpacity,
                    }),
                    name: `${baseStem}-watermarked.pdf`,
                  }))
                }
              >
                {t.pdfTools.watermarkRun}
              </button>
            </>
          )}
        </div>
      )}

      {/* Page Numbers & Header/Footer */}
      {toolTab === 'headers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {!activeTab?.pdf ? (
            <p>{t.sidebar.noDocumentOpen}</p>
          ) : (
            <>
              <label className="field-label">
                {t.pdfTools.headerText}
                <input type="text" value={headerText} onChange={(e) => setHeaderText(e.target.value)} />
              </label>
              <label className="field-label">
                {t.pdfTools.footerText}
                <input type="text" value={footerText} onChange={(e) => setFooterText(e.target.value)} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="checkbox"
                  checked={includePageNums}
                  onChange={(e) => setIncludePageNums(e.target.checked)}
                />
                {t.pdfTools.includePageNumbers}
              </label>
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={() =>
                  void runTool(async () => ({
                    bytes: await addHeaderFooterToPdf(activeTab.bytes, {
                      headerText,
                      footerText,
                      includePageNumbers: includePageNums,
                      locale,
                    }),
                    name: `${baseStem}-numbered.pdf`,
                  }))
                }
              >
                {t.pdfTools.applyHeaderFooter}
              </button>
            </>
          )}
        </div>
      )}

      {/* Images -> PDF */}
      {toolTab === 'images' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <label className="btn-pill" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}>
            {t.pdfTools.imagesToPdfSelect}
            <input type="file" accept="image/png,image/jpeg" multiple hidden onChange={handleAddImages} />
          </label>
          {imgFiles.map((im, idx) => (
            <div key={`${im.name}-${idx}`} className="sidebar-card" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <span>
                {idx + 1}. {im.name}
              </span>
              <button
                type="button"
                className="btn-icon"
                aria-label={t.common.delete}
                onClick={() => setImgFiles((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn-primary"
            disabled={busy || imgFiles.length === 0}
            onClick={() =>
              void runTool(async () => ({
                bytes: await convertImagesToPdf(imgFiles),
                name: 'images-bundle.pdf',
              }))
            }
          >
            {t.pdfTools.imagesToPdfRun}
          </button>
        </div>
      )}

      {/* Phase 3B: Advanced Page Operations (Odd/Even, 2-Up, Book Spreads, Blank/Duplicate Audit) */}
      {toolTab === 'advanced' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {!activeTab?.pdf ? (
            <p>{t.sidebar.noDocumentOpen}</p>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setErrorMsg(null);
                    try {
                      const res = await splitOddAndEvenPages(activeTab.bytes, activeTab.pdf?.numPages);
                      if (res.oddPdf) {
                        await onOutputPdf(res.oddPdf, `${baseStem}-odd-pages.pdf`, true);
                      }
                      if (res.evenPdf) {
                        await onOutputPdf(res.evenPdf, `${baseStem}-even-pages.pdf`, true);
                      }
                      onClose();
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : String(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {t.proTools.oddEvenSplit}
                </button>

                <button
                  type="button"
                  className="btn-pill"
                  disabled={busy}
                  onClick={() =>
                    void runTool(async () => ({
                      bytes: await createTwoUpPdf(activeTab.bytes),
                      name: `${baseStem}-2up.pdf`,
                    }))
                  }
                >
                  {t.proTools.twoUpLayout}
                </button>

                <button
                  type="button"
                  className="btn-pill"
                  disabled={busy}
                  onClick={() =>
                    void runTool(async () => ({
                      bytes: await splitBookSpreads(activeTab.bytes),
                      name: `${baseStem}-book-split.pdf`,
                    }))
                  }
                >
                  {t.proTools.bookSpreadSplit}
                </button>

                <button
                  type="button"
                  className="btn-pill"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setErrorMsg(null);
                    try {
                      const texts: string[] = [];
                      for (let p = 1; p <= activeTab.pdf!.numPages; p++) {
                        texts.push(await extractPageReadableText(activeTab.pdf!.proxy, p));
                      }
                      setPageAudit(detectBlankAndDuplicatePages(texts));
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : String(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {t.proTools.detectBlankDuplicate}
                </button>
              </div>

              {pageAudit && (
                <div className="sidebar-card" style={{ gap: '6px' }}>
                  <div>
                    <strong>{t.proTools.blankPagesFound}:</strong>{' '}
                    {pageAudit
                      .filter((f) => f.isLikelyBlank)
                      .map((f) => f.pageNumber)
                      .join(', ') || t.common.none}
                  </div>
                  <div>
                    <strong>{t.proTools.duplicatePagesFound}:</strong>{' '}
                    {pageAudit
                      .filter((f) => f.duplicateOfPage !== null)
                      .map((f) => `#${f.pageNumber} (= #${f.duplicateOfPage})`)
                      .join(', ') || t.common.none}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </NativeModalDialog>
  );
};

export const SecurityInspectorDialog: React.FC<{
  open: boolean;
  activeTab: OpenDocumentTab | null;
  onClose: () => void;
  onOutputPdf: (bytes: Uint8Array, suggestedName: string, openInTab: boolean) => Promise<void>;
}> = ({ open, activeTab, onClose, onOutputPdf }) => {
  const { t } = useI18n();
  const [audit, setAudit] = useState<PdfSecurityAuditReport | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [subject, setSubject] = useState('');
  const [keywords, setKeywords] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !activeTab?.pdf) {
      setAudit(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await inspectPdfSecurity(activeTab.bytes);
        if (cancelled) return;
        setAudit(res);
        setTitle(res.metadataFields.Title ?? '');
        setAuthor(res.metadataFields.Author ?? '');
        setSubject(res.metadataFields.Subject ?? '');
        setKeywords(res.metadataFields.Keywords ?? '');
      } catch {
        // Ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, activeTab]);

  const stem = activeTab?.name.replace(/\.pdf$/i, '') || 'document';

  return (
    <NativeModalDialog open={open} title={t.pdfTools.securityAuditTitle} onClose={onClose}>
      {!activeTab?.pdf ? (
        <p>{t.sidebar.noDocumentOpen}</p>
      ) : !audit ? (
        <p>{t.common.loading}</p>
      ) : (
        <>
          <div className="sidebar-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {audit.hasEmbeddedJavaScript ? (
                <ShieldAlert size={18} color="var(--warning)" aria-hidden="true" />
              ) : (
                <ShieldCheck size={18} color="var(--success)" aria-hidden="true" />
              )}
              <strong>
                {audit.hasEmbeddedJavaScript ? t.pdfTools.jsDetected : t.pdfTools.jsNone}
              </strong>
            </div>
            <div>
              {t.pdfTools.attachmentsCount}: <strong>{audit.attachmentCount}</strong>
            </div>
            <div>
              {t.pdfTools.externalLinksCount}: <strong>{audit.externalLinks.length}</strong>
            </div>
            <div>
              {t.pdfTools.encryptedFlag}: <strong>{audit.isEncrypted ? 'Encrypted' : 'Unencrypted'}</strong>
            </div>
          </div>

          <h2 style={{ fontSize: '13.5px', margin: '4px 0 0' }}>{t.pdfTools.metadataTitle}</h2>
          <div className="form-grid">
            <label className="field-label">
              {t.pdfTools.metaTitle}
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="field-label">
              {t.pdfTools.metaAuthor}
              <input type="text" value={author} onChange={(e) => setAuthor(e.target.value)} />
            </label>
            <label className="field-label">
              {t.pdfTools.metaSubject}
              <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} />
            </label>
            <label className="field-label">
              {t.pdfTools.metaKeywords}
              <input type="text" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
            </label>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const out = await updatePdfMetadata(activeTab.bytes, {
                    title,
                    author,
                    subject,
                    keywords: keywords.split(',').map((k) => k.trim()).filter(Boolean),
                  });
                  await onOutputPdf(out, `${stem}-metadata.pdf`, true);
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t.pdfTools.saveMetadataPdf}
            </button>

            <button
              type="button"
              className="btn-pill"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const out = await sanitizePdfMetadataAndActions(activeTab.bytes);
                  await onOutputPdf(out, `${stem}-sanitized.pdf`, true);
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t.pdfTools.sanitizeMetadataPdf}
            </button>
          </div>
        </>
      )}
    </NativeModalDialog>
  );
};

export const SourceMetadataDialog: React.FC<{
  source: SourceMetadata | null;
  onClose: () => void;
  onSave: (updated: SourceMetadata) => void;
}> = ({ source, onClose, onSave }) => {
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState('');
  const [year, setYear] = useState('');
  const [journal, setJournal] = useState('');
  const [doi, setDoi] = useState('');
  const [isbn, setIsbn] = useState('');

  useEffect(() => {
    if (!source) return;
    setTitle(source.title ?? '');
    setAuthors(source.authors.join('; '));
    setYear(source.year ?? '');
    setJournal(source.journal ?? '');
    setDoi(source.doi ?? '');
    setIsbn(source.isbn ?? '');
  }, [source]);

  return (
    <NativeModalDialog
      open={Boolean(source)}
      title={t.sidebar.verifyMetadata}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-pill" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              if (!source) return;
              onSave({
                ...source,
                title: title.trim() || undefined,
                authors: authors
                  .split(/[;,]/)
                  .map((a) => a.trim())
                  .filter(Boolean),
                year: year.trim() || undefined,
                journal: journal.trim() || undefined,
                doi: doi.trim() || undefined,
                isbn: isbn.trim() || undefined,
                verificationStatus: 'verified',
              });
              onClose();
            }}
          >
            {t.common.save} ({t.common.verified})
          </button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field-label">
          {t.pdfTools.metaTitle}
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field-label">
          {t.pdfTools.metaAuthor} (;)
          <input type="text" value={authors} onChange={(e) => setAuthors(e.target.value)} />
        </label>
        <label className="field-label">
          {t.pdfTools.metaYear}
          <input type="text" value={year} onChange={(e) => setYear(e.target.value)} />
        </label>
        <label className="field-label">
          {t.pdfTools.metaJournal}
          <input type="text" value={journal} onChange={(e) => setJournal(e.target.value)} />
        </label>
        <label className="field-label">
          {t.pdfTools.metaDoi}
          <input type="text" value={doi} onChange={(e) => setDoi(e.target.value)} />
        </label>
        <label className="field-label">
          {t.pdfTools.metaIsbn}
          <input type="text" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
        </label>
      </div>
    </NativeModalDialog>
  );
};

export interface PaletteCommand {
  id: string;
  label: string;
  shortcut?: string;
  run: () => void;
}

export const CommandPaletteDialog: React.FC<{
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
}> = ({ open, commands, onClose }) => {
  const { t } = useI18n();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const filtered = query.trim()
    ? commands.filter((c) => c.label.toLocaleLowerCase('tr-TR').includes(query.trim().toLocaleLowerCase('tr-TR')))
    : commands;

  return (
    <NativeModalDialog open={open} title={t.menu.commandPalette} onClose={onClose}>
      <input
        type="search"
        autoFocus
        placeholder={t.dialogs.commandPalettePlaceholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ padding: '8px 10px', fontSize: '13.5px' }}
      />
      <div style={{ maxBlockSize: '340px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {filtered.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>{t.dialogs.noMatchingCommands}</p>
        ) : (
          filtered.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              className="menu-item"
              onClick={() => {
                onClose();
                cmd.run();
              }}
            >
              <span>{cmd.label}</span>
              {cmd.shortcut && <span className="menu-shortcut">{cmd.shortcut}</span>}
            </button>
          ))
        )}
      </div>
    </NativeModalDialog>
  );
};

export const ConversionReportDialog: React.FC<{
  report: ConversionReport | null;
  onClose: () => void;
}> = ({ report, onClose }) => {
  const { t } = useI18n();
  return (
    <NativeModalDialog
      open={Boolean(report)}
      title={t.editor.conversionReportTitle}
      onClose={onClose}
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          {t.common.close}
        </button>
      }
    >
      {report && (
        <>
          <div className="sidebar-card">
            <strong style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)' }}>
              <CheckCircle2 size={15} aria-hidden="true" /> {t.editor.conversionReportPreserved}
            </strong>
            <ul style={{ margin: '4px 0 0', paddingInlineStart: '18px' }}>
              {report.preserved.length > 0 ? (
                report.preserved.map((item, i) => <li key={i}>{item}</li>)
              ) : (
                <li>{t.common.none}</li>
              )}
            </ul>
          </div>
          {report.warnings.length > 0 && (
            <div className="sidebar-card" style={{ borderColor: 'var(--warning)' }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--warning)' }}>
                <AlertTriangle size={15} aria-hidden="true" /> {t.editor.conversionReportWarnings}
              </strong>
              <ul style={{ margin: '4px 0 0', paddingInlineStart: '18px' }}>
                {report.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </NativeModalDialog>
  );
};

export const AboutGuideDialog: React.FC<{
  mode: 'about' | 'shortcuts' | 'guide' | null;
  onClose: () => void;
}> = ({ mode, onClose }) => {
  const { t } = useI18n();
  const title =
    mode === 'shortcuts'
      ? t.dialogs.shortcutsTitle
      : mode === 'guide'
        ? t.menu.quickStartGuide
        : `${t.dialogs.aboutTitle} — ${BRAND.name}`;

  return (
    <NativeModalDialog
      open={Boolean(mode)}
      title={title}
      onClose={onClose}
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          {t.common.close}
        </button>
      }
    >
      {mode === 'about' && (
        <>
          <p style={{ margin: 0, lineHeight: 1.6 }}>
            <strong>
              {BRAND.name} v{BRAND.version}
            </strong>{' '}
            — {t.dialogs.aboutDesc}
          </p>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
            Offline-First · Zero Mandatory Account · Zero Telemetry · Permissive Open-Source Stack (MIT / Apache-2.0 / BSD / ISC / OFL-1.1)
          </p>
        </>
      )}
      {mode === 'shortcuts' && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <tbody>
            {[
              ['Ctrl + K', t.menu.commandPalette],
              ['Ctrl + O', t.menu.openFiles],
              ['Ctrl + F', t.menu.findInPdf],
              ['Ctrl + S', t.menu.saveSnapshot],
              ['Ctrl + =', t.menu.zoomIn],
              ['Ctrl + -', t.menu.zoomOut],
              ['Esc', t.common.close],
            ].map(([keys, desc]) => (
              <tr key={keys} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '6px 4px', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{keys}</td>
                <td style={{ padding: '6px 4px' }}>{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {mode === 'guide' && (
        <ol style={{ margin: 0, paddingInlineStart: '18px', lineHeight: 1.65 }}>
          <li>{t.viewer.dropZoneTitle} — PDF, DOCX, MD, TXT, HTML, PNG/JPEG, BibTeX/RIS.</li>
          <li>{t.selectionMenu.transferWithSource} — {t.selectionMenu.smartCleanEnabled}.</li>
          <li>{t.editor.jumpToSource} — {t.editor.sourceLinkTooltip}.</li>
          <li>{t.menu.exportDocx} / {t.menu.exportPdf} / {t.menu.backupWorkspace}.</li>
        </ol>
      )}
    </NativeModalDialog>
  );
};
