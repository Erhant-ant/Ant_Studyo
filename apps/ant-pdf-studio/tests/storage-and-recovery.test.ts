import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createWorkspace,
  ensureDefaultWorkspace,
  exportWorkspaceArchive,
  importWorkspaceArchive,
  listDocumentSnapshots,
  listTrashItems,
  listWorkingDocuments,
  resetDbConnectionForTests,
  restoreTrashItem,
  saveDocumentSnapshot,
  saveSourceBlob,
  saveWorkingDocument,
  softDeleteWorkingDocument,
} from '../src/core/storage/workspaceStore';
import { DEFAULT_PAGE_SETUP } from '../src/core/storage/types';

describe('IndexedDB Persistence, Crash Recovery, Snapshots, Trash & Portable Backups', () => {
  beforeEach(() => {
    resetDbConnectionForTests();
  });

  it('recovers saved working documents after simulated crash/connection reset', async () => {
    const { workspace, documents } = await ensureDefaultWorkspace('Tez Çalışmam');
    const doc = documents[0];
    const edited = {
      ...doc,
      title: 'Bölüm 1: Giriş',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Çökme sonrası kurtarılacak metin.' }] }],
      },
      wordCount: 4,
      charCount: 33,
      updatedAt: Date.now(),
    };
    await saveWorkingDocument(edited);

    // Simulate process reload / crash recovery
    resetDbConnectionForTests();
    const reloaded = await listWorkingDocuments(workspace.id);
    const hit = reloaded.find((d) => d.id === doc.id);
    expect(hit?.title).toBe('Bölüm 1: Giriş');
    expect(JSON.stringify(hit?.content)).toContain('Çökme sonrası kurtarılacak metin.');
  });

  it('saves version snapshots and restores soft-deleted drafts from Recovery Trash', async () => {
    const { workspace, initialDoc } = await createWorkspace('Snapshot Test WS', 'Taslak 1');
    const snap = await saveDocumentSnapshot(
      {
        ...initialDoc,
        content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Sürüm V1' }] }] },
        wordCount: 2,
      },
      'V1 Checkpoint',
    );
    expect(snap.label).toBe('V1 Checkpoint');

    const snaps = await listDocumentSnapshots(initialDoc.id);
    expect(snaps.some((s) => s.label === 'V1 Checkpoint')).toBe(true);

    // Soft-delete document -> Trash -> Restore
    const trashItem = await softDeleteWorkingDocument(initialDoc);
    expect((await listWorkingDocuments(workspace.id)).find((d) => d.id === initialDoc.id)).toBeUndefined();
    expect((await listTrashItems(workspace.id)).some((t) => t.id === trashItem.id)).toBe(true);

    await restoreTrashItem(trashItem.id);
    expect((await listWorkingDocuments(workspace.id)).find((d) => d.id === initialDoc.id)).toBeDefined();
  });

  it('exports and restores portable .antstudio.zip backups (with optional embedded source PDFs)', async () => {
    const { workspace, initialDoc } = await createWorkspace('Portable Backup WS', 'Araştırma');
    await saveWorkingDocument({
      ...initialDoc,
      pageSetup: { ...DEFAULT_PAGE_SETUP },
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Taşınabilir yedek verisi.' }] }],
      },
      wordCount: 3,
      charCount: 25,
    });
    const fakePdf = new TextEncoder().encode('%PDF-1.7\n%synthetic\n');
    const buf = new ArrayBuffer(fakePdf.byteLength);
    new Uint8Array(buf).set(fakePdf);
    await saveSourceBlob({
      docId: 'pdf_backup_1',
      workspaceId: workspace.id,
      name: 'kaynak.pdf',
      mimeType: 'application/pdf',
      fileHash: 'hash_backup',
      bytes: buf,
      savedAt: Date.now(),
    });

    const archiveWithPdf = await exportWorkspaceArchive(workspace.id, true);
    const archiveWithoutPdf = await exportWorkspaceArchive(workspace.id, false);
    expect(archiveWithPdf.byteLength).toBeGreaterThan(archiveWithoutPdf.byteLength);

    const restoredWs = await importWorkspaceArchive(archiveWithPdf);
    expect(restoredWs.name).toContain('Portable Backup WS');
    const restoredDocs = await listWorkingDocuments(restoredWs.id);
    expect(JSON.stringify(restoredDocs[0]?.content)).toContain('Taşınabilir yedek verisi.');
  });
});
