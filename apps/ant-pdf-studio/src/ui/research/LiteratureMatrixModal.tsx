import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  ExternalLink,
  Plus,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  exportMatrixToCsv,
  exportMatrixToDocx,
  exportMatrixToJson,
  exportMatrixToPdf,
  exportMatrixToXlsx,
  reorderMatrixColumn,
} from '../../core/research/literatureMatrix';
import { createId } from '../../core/storage/workspaceStore';
import { platformAdapter } from '../../platform/adapter';
import type { LiteratureMatrixRecord, LiteratureMatrixRow, SourceMetadata } from '../../core/storage/types';

interface LiteratureMatrixModalProps {
  open: boolean;
  matrix: LiteratureMatrixRecord;
  sources: SourceMetadata[];
  onClose: () => void;
  onChangeMatrix: (updated: LiteratureMatrixRecord) => void;
  onJumpToSourceDoc: (docId: string, docName: string, pageNumber: number) => void;
  onNotify: (msg: string) => void;
}

export const LiteratureMatrixModal: React.FC<LiteratureMatrixModalProps> = ({
  open,
  matrix,
  sources,
  onClose,
  onChangeMatrix,
  onJumpToSourceDoc,
  onNotify,
}) => {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [newColName, setNewColName] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const addStudyRow = (fromSource?: SourceMetadata) => {
    const now = Date.now();
    const cells: Record<string, string> = {};
    if (fromSource) {
      cells.author = fromSource.authors.join('; ');
      cells.year = fromSource.year ?? '';
      cells.title = fromSource.title ?? fromSource.fileName;
      cells.sourcePage = fromSource.fileName;
    }
    const row: LiteratureMatrixRow = {
      id: createId('row'),
      cells,
      sourceDocName: fromSource?.fileName,
      createdAt: now,
      updatedAt: now,
    };
    onChangeMatrix({
      ...matrix,
      rows: [...matrix.rows, row],
      updatedAt: now,
    });
  };

  const updateCell = (rowId: string, colId: string, value: string) => {
    onChangeMatrix({
      ...matrix,
      rows: matrix.rows.map((r) =>
        r.id === rowId ? { ...r, cells: { ...r.cells, [colId]: value }, updatedAt: Date.now() } : r,
      ),
      updatedAt: Date.now(),
    });
  };

  const deleteRow = (rowId: string) => {
    onChangeMatrix({
      ...matrix,
      rows: matrix.rows.filter((r) => r.id !== rowId),
      updatedAt: Date.now(),
    });
  };

  const addColumn = () => {
    const label = newColName.trim();
    if (!label) return;
    const id = createId('col');
    onChangeMatrix({
      ...matrix,
      columns: [...matrix.columns, { id, label }],
      updatedAt: Date.now(),
    });
    setNewColName('');
  };

  const deleteColumn = (colId: string) => {
    if (matrix.columns.length <= 1) return;
    onChangeMatrix({
      ...matrix,
      columns: matrix.columns.filter((c) => c.id !== colId),
      updatedAt: Date.now(),
    });
  };

  const handleExport = async (fmt: 'xlsx' | 'csv' | 'docx' | 'pdf' | 'json') => {
    try {
      if (fmt === 'xlsx') {
        const bytes = await exportMatrixToXlsx(matrix);
        await platformAdapter.saveBlob(
          new Blob([new Uint8Array(bytes)], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
          {
            suggestedName: `${matrix.name}.xlsx`,
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            extension: '.xlsx',
          },
        );
      } else if (fmt === 'csv') {
        const csv = exportMatrixToCsv(matrix);
        await platformAdapter.saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), {
          suggestedName: `${matrix.name}.csv`,
          mimeType: 'text/csv',
          extension: '.csv',
        });
      } else if (fmt === 'docx') {
        const bytes = await exportMatrixToDocx(matrix);
        await platformAdapter.saveBlob(
          new Blob([new Uint8Array(bytes)], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          }),
          {
            suggestedName: `${matrix.name}.docx`,
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            extension: '.docx',
          },
        );
      } else if (fmt === 'pdf') {
        const bytes = await exportMatrixToPdf(matrix);
        await platformAdapter.saveBlob(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), {
          suggestedName: `${matrix.name}.pdf`,
          mimeType: 'application/pdf',
          extension: '.pdf',
        });
      } else {
        const json = exportMatrixToJson(matrix);
        await platformAdapter.saveBlob(new Blob([json], { type: 'application/json;charset=utf-8' }), {
          suggestedName: `${matrix.name}.json`,
          mimeType: 'application/json',
          extension: '.json',
        });
      }
      onNotify(`${t.common.export} (${fmt.toUpperCase()})`);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        onNotify(`${t.common.error}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Table2 size={18} aria-hidden="true" />
          <h1 id={titleId}>{t.researchSuite.matrixTitle}</h1>
          <input
            type="text"
            aria-label={t.researchSuite.matrixTitle}
            value={matrix.name}
            onChange={(e) => onChangeMatrix({ ...matrix, name: e.target.value, updatedAt: Date.now() })}
            style={{ padding: '4px 8px', fontWeight: 600 }}
          />
        </div>
        <button type="button" className="btn-icon" aria-label={t.common.close} onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="dialog-body" style={{ flex: 1, minBlockSize: 0 }}>
        {/* Matrix Action Bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            <button type="button" className="btn-primary" onClick={() => addStudyRow()}>
              <Plus size={14} aria-hidden="true" /> {t.researchSuite.addRow}
            </button>
            {sources.length > 0 && (
              <select
                aria-label="Add row from source"
                defaultValue=""
                onChange={(e) => {
                  const hit = sources.find((s) => s.id === e.target.value);
                  if (hit) addStudyRow(hit);
                  e.target.value = '';
                }}
                style={{ padding: '5px 8px' }}
              >
                <option value="">+ {t.sidebar.sources}...</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {(s.title || s.fileName).slice(0, 42)}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              placeholder={t.researchSuite.newColumnPlaceholder}
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addColumn();
              }}
              style={{ padding: '5px 8px', width: '170px' }}
            />
            <button type="button" className="btn-pill" onClick={addColumn}>
              <Plus size={13} aria-hidden="true" /> {t.researchSuite.addColumn}
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
            {(['xlsx', 'csv', 'docx', 'pdf', 'json'] as const).map((fmt) => (
              <button key={fmt} type="button" className="btn-pill" onClick={() => void handleExport(fmt)}>
                <Download size={12} aria-hidden="true" /> {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Editable Matrix Table */}
        <div style={{ flex: 1, overflow: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '6px' }}>
          {matrix.rows.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
              {t.researchSuite.noRowsYet}
            </div>
          ) : (
            <table className="matrix-table">
              <thead>
                <tr>
                  <th style={{ width: '48px' }}>#</th>
                  {matrix.columns.map((col, idx) => (
                    <th key={col.id}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                        <span>{col.label}</span>
                        <span style={{ display: 'inline-flex', gap: '2px' }}>
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ minBlockSize: '20px', minInlineSize: '20px', padding: '1px' }}
                            disabled={idx === 0}
                            aria-label="Move column left"
                            onClick={() => onChangeMatrix(reorderMatrixColumn(matrix, col.id, -1))}
                          >
                            <ArrowLeft size={11} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ minBlockSize: '20px', minInlineSize: '20px', padding: '1px' }}
                            disabled={idx === matrix.columns.length - 1}
                            aria-label="Move column right"
                            onClick={() => onChangeMatrix(reorderMatrixColumn(matrix, col.id, 1))}
                          >
                            <ArrowRight size={11} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ minBlockSize: '20px', minInlineSize: '20px', padding: '1px' }}
                            disabled={matrix.columns.length <= 1}
                            aria-label={`Delete column ${col.label}`}
                            onClick={() => deleteColumn(col.id)}
                          >
                            <Trash2 size={11} aria-hidden="true" />
                          </button>
                        </span>
                      </div>
                    </th>
                  ))}
                  <th style={{ width: '64px' }} />
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((row, rIdx) => (
                  <tr key={row.id}>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{rIdx + 1}</td>
                    {matrix.columns.map((col) => (
                      <td key={col.id}>
                        <textarea
                          rows={2}
                          className="matrix-cell-input"
                          aria-label={`${col.label} row ${rIdx + 1}`}
                          value={row.cells[col.id] ?? ''}
                          onChange={(e) => updateCell(row.id, col.id, e.target.value)}
                        />
                      </td>
                    ))}
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
                        {row.sourceDocId && row.sourcePage && (
                          <button
                            type="button"
                            className="btn-icon"
                            title={t.editor.jumpToSource}
                            aria-label={t.editor.jumpToSource}
                            onClick={() => {
                              onClose();
                              onJumpToSourceDoc(row.sourceDocId!, row.sourceDocName || 'PDF', row.sourcePage!);
                            }}
                          >
                            <ExternalLink size={13} aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-icon"
                          aria-label={t.common.delete}
                          onClick={() => deleteRow(row.id)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </dialog>
  );
};
