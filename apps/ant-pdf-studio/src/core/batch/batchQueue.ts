import JSZip from 'jszip';
import {
  addHeaderFooterToPdf,
  addTextWatermarkToPdf,
  mergePdfs,
  sanitizePdfMetadataAndActions,
} from '../pdf/pdfTools';
import { extractPageReadableText, loadPdfFromBytes } from '../pdf/pdfViewerEngine';
import { sanitizeFilename } from '../security/pathGuard';

export type BatchOperationKind =
  | 'watermark'
  | 'sanitize-metadata'
  | 'page-numbers'
  | 'extract-text'
  | 'merge-all'
  | 'batch-rename';

export type BatchJobStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface BatchJobItem {
  id: string;
  fileName: string;
  bytes: Uint8Array;
  status: BatchJobStatus;
  progress: number;
  outputName?: string;
  outputBytes?: Uint8Array;
  error?: string;
}

export interface BatchRunOptions {
  operation: BatchOperationKind;
  concurrency: number;
  watermarkText?: string;
  watermarkOpacity?: number;
  headerText?: string;
  footerText?: string;
  includePageNumbers?: boolean;
  renamePattern?: string;
  locale?: 'tr-TR' | 'en-US';
  onUpdate: (jobs: BatchJobItem[]) => void;
  isPaused: () => boolean;
  isCancelled: () => boolean;
}

function applyRenamePattern(pattern: string, origName: string, indexOneBased: number): string {
  const stem = origName.replace(/\.pdf$/i, '');
  const raw = (pattern || '{index}_{name}')
    .replace(/\{index\}/g, String(indexOneBased).padStart(2, '0'))
    .replace(/\{name\}/g, stem);
  const safe = sanitizeFilename(raw, `doc_${indexOneBased}`);
  return safe.toLowerCase().endsWith('.pdf') ? safe : `${safe}.pdf`;
}

/**
 * Executes a non-destructive batch queue with configurable worker concurrency,
 * pause/resume/cancel support, error isolation per file, and ZIP packaging of outputs.
 */
export async function runBatchQueue(
  initialJobs: BatchJobItem[],
  options: BatchRunOptions,
): Promise<{ jobs: BatchJobItem[]; outputZipBytes: Uint8Array | null; mergedPdfBytes: Uint8Array | null }> {
  const jobs: BatchJobItem[] = initialJobs.map((j) => ({ ...j }));
  const emit = () => options.onUpdate(jobs.map((j) => ({ ...j })));

  const waitWhilePaused = async () => {
    while (options.isPaused() && !options.isCancelled()) {
      await new Promise((r) => setTimeout(r, 120));
    }
  };

  if (options.operation === 'merge-all') {
    const activeJobs = jobs.filter((j) => j.status === 'pending' || j.status === 'failed');
    for (const j of activeJobs) {
      j.status = 'running';
      j.progress = 50;
    }
    emit();
    try {
      const mergedPdfBytes = await mergePdfs(activeJobs.map((j) => j.bytes));
      for (const j of activeJobs) {
        j.status = 'completed';
        j.progress = 100;
        j.outputName = 'batch-merged.pdf';
      }
      emit();
      return { jobs, outputZipBytes: null, mergedPdfBytes };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      for (const j of activeJobs) {
        j.status = 'failed';
        j.error = msg;
      }
      emit();
      return { jobs, outputZipBytes: null, mergedPdfBytes: null };
    }
  }

  let cursor = 0;
  const maxWorkers = Math.max(1, Math.min(4, Math.floor(options.concurrency || 2)));

  const workerLoop = async () => {
    while (cursor < jobs.length) {
      await waitWhilePaused();
      if (options.isCancelled()) {
        for (const j of jobs) {
          if (j.status === 'pending') j.status = 'cancelled';
        }
        emit();
        return;
      }

      const idx = cursor++;
      const job = jobs[idx];
      if (!job || (job.status !== 'pending' && job.status !== 'failed')) continue;

      job.status = 'running';
      job.progress = 15;
      job.error = undefined;
      emit();

      try {
        const stem = sanitizeFilename(job.fileName.replace(/\.pdf$/i, ''), `file_${idx + 1}`);
        if (options.operation === 'watermark') {
          job.outputBytes = await addTextWatermarkToPdf(job.bytes, {
            text: options.watermarkText || 'DRAFT',
            opacity: options.watermarkOpacity ?? 0.22,
          });
          job.outputName = `${stem}-watermarked.pdf`;
        } else if (options.operation === 'sanitize-metadata') {
          job.outputBytes = await sanitizePdfMetadataAndActions(job.bytes);
          job.outputName = `${stem}-sanitized.pdf`;
        } else if (options.operation === 'page-numbers') {
          job.outputBytes = await addHeaderFooterToPdf(job.bytes, {
            headerText: options.headerText,
            footerText: options.footerText,
            includePageNumbers: options.includePageNumbers ?? true,
            locale: options.locale,
          });
          job.outputName = `${stem}-numbered.pdf`;
        } else if (options.operation === 'extract-text') {
          const loaded = await loadPdfFromBytes(job.bytes);
          try {
            const texts: string[] = [];
            for (let p = 1; p <= loaded.numPages; p++) {
              texts.push(await extractPageReadableText(loaded.proxy, p));
            }
            job.outputBytes = new TextEncoder().encode(texts.join('\n\n'));
            job.outputName = `${stem}.txt`;
          } finally {
            await loaded.dispose();
          }
        } else if (options.operation === 'batch-rename') {
          // Non-destructive copy with renamed filename
          job.outputBytes = new Uint8Array(job.bytes);
          job.outputName = applyRenamePattern(options.renamePattern || '{index}_{name}', job.fileName, idx + 1);
        }

        job.status = 'completed';
        job.progress = 100;
      } catch (err) {
        job.status = 'failed';
        job.progress = 0;
        job.error = err instanceof Error ? err.message : String(err);
      }
      emit();
    }
  };

  await Promise.all(Array.from({ length: maxWorkers }, () => workerLoop()));

  // Bundle all completed outputs into one clean ZIP archive
  const completed = jobs.filter((j) => j.status === 'completed' && j.outputBytes && j.outputName);
  let outputZipBytes: Uint8Array | null = null;
  if (completed.length > 0) {
    const zip = new JSZip();
    const usedNames = new Set<string>();
    for (const j of completed) {
      let name = j.outputName!;
      let suffix = 1;
      while (usedNames.has(name)) {
        name = name.replace(/(\.[^.]+)$/, `_${suffix++}$1`);
      }
      usedNames.add(name);
      zip.file(name, j.outputBytes!);
    }
    outputZipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  return { jobs, outputZipBytes, mergedPdfBytes: null };
}
