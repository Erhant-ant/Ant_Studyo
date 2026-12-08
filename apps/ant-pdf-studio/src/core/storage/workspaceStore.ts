import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import JSZip from 'jszip';
import { BRAND } from '../../config/brand';
import { loadAndAuditZip } from '../security/zipGuard';
import { assertSafeArchiveEntryPath, sanitizeFilename } from '../security/pathGuard';
import {
  DEFAULT_PAGE_SETUP,
  type BookmarkRecord,
  type DocumentSnapshotRecord,
  type IndexedLocalDocument,
  type LiteratureMatrixRecord,
  type PdfAnnotationRecord,
  type SourceMetadata,
  type StoredSourceBlob,
  type TrashItemRecord,
  type VisualBoardRecord,
  type VocabularyCardRecord,
  type WorkingDocumentRecord,
  type WorkspaceRecord,
} from './types';

interface AntStudioDBSchema extends DBSchema {
  workspaces: {
    key: string;
    value: WorkspaceRecord;
  };
  workingDocuments: {
    key: string;
    value: WorkingDocumentRecord;
    indexes: { 'by-workspace': string };
  };
  documentSnapshots: {
    key: string;
    value: DocumentSnapshotRecord;
    indexes: { 'by-document': string; 'by-workspace': string };
  };
  trash: {
    key: string;
    value: TrashItemRecord;
    indexes: { 'by-workspace': string };
  };
  annotations: {
    key: string;
    value: PdfAnnotationRecord;
    indexes: { 'by-workspace': string; 'by-doc': string };
  };
  bookmarks: {
    key: string;
    value: BookmarkRecord;
    indexes: { 'by-workspace': string; 'by-doc': string };
  };
  citations: {
    key: string;
    value: SourceMetadata;
    indexes: { 'by-workspace': string };
  };
  vocabulary: {
    key: string;
    value: VocabularyCardRecord;
    indexes: { 'by-workspace': string };
  };
  sourceBlobs: {
    key: string;
    value: StoredSourceBlob;
    indexes: { 'by-workspace': string };
  };
  literatureMatrices: {
    key: string;
    value: LiteratureMatrixRecord;
    indexes: { 'by-workspace': string };
  };
  researchBoards: {
    key: string;
    value: VisualBoardRecord;
    indexes: { 'by-workspace': string };
  };
  folderIndex: {
    key: string;
    value: IndexedLocalDocument;
    indexes: { 'by-workspace': string };
  };
}

let dbPromise: Promise<IDBPDatabase<AntStudioDBSchema>> | null = null;

export function resetDbConnectionForTests(): void {
  dbPromise = null;
}

export async function getStudioDb(dbName: string = BRAND.dbName): Promise<IDBPDatabase<AntStudioDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<AntStudioDBSchema>(dbName, BRAND.dbVersion, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('workspaces')) {
          db.createObjectStore('workspaces', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('workingDocuments')) {
          const store = db.createObjectStore('workingDocuments', { keyPath: 'id' });
          store.createIndex('by-workspace', 'workspaceId');
        }
        if (!db.objectStoreNames.contains('documentSnapshots')) {
          const store = db.createObjectStore('documentSnapshots', { keyPath: 'id' });
          store.createIndex('by-document', 'documentId');
          store.createIndex('by-workspace', 'workspaceId');
        }
        if (!db.objectStoreNames.contains('trash')) {
          const store = db.createObjectStore('trash', { keyPath: 'id' });
          store.createIndex('by-workspace', 'workspaceId');
        }
        if (!db.objectStoreNames.contains('annotations')) {
          const store = db.createObjectStore('annotations', { keyPath: 'id' });
          store.createIndex('by-workspace', 'workspaceId');
          store.createIndex('by-doc', 'docId');
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          const store = db.createObjectStore('bookmarks', { keyPath: 'id' });
          store.createIndex('by-workspace', 'workspaceId');
          store.createIndex('by-doc', 'docId');
        }
        if (!db.objectStoreNames.contains('citations')) {
          const store = db.createObjectStore('citations', { keyPath: 'id' });
          store.createIndex('by-workspace', 'workspaceId');
        }
        if (!db.objectStoreNames.contains('vocabulary')) {
          const store = db.createObjectStore('vocabulary', { keyPath: 'id' });
          store.createIndex('by-workspace', 'workspaceId');
        }
        if (!db.objectStoreNames.contains('sourceBlobs')) {
          const store = db.createObjectStore('sourceBlobs', { keyPath: 'docId' });
          store.createIndex('by-workspace', 'workspaceId');
        }
        if (!db.objectStoreNames.contains('literatureMatrices')) {
          const store = db.createObjectStore('literatureMatrices', { keyPath: 'id' });
          store.createIndex('by-workspace', 'workspaceId');
        }
        if (!db.objectStoreNames.contains('researchBoards')) {
          const store = db.createObjectStore('researchBoards', { keyPath: 'id' });
          store.createIndex('by-workspace', 'workspaceId');
        }
        if (!db.objectStoreNames.contains('folderIndex')) {
          const store = db.createObjectStore('folderIndex', { keyPath: 'id' });
          store.createIndex('by-workspace', 'workspaceId');
        }
      },
    });
  }
  return dbPromise;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash in non-WebCrypto environments
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export async function ensureDefaultWorkspace(defaultName = 'Varsayılan Çalışma Alanı'): Promise<{
  workspace: WorkspaceRecord;
  documents: WorkingDocumentRecord[];
}> {
  const db = await getStudioDb();
  let workspaces = await db.getAll('workspaces');
  let workspace: WorkspaceRecord;

  if (workspaces.length === 0) {
    const now = Date.now();
    workspace = {
      id: 'ws_default',
      name: defaultName,
      recentFiles: [],
      createdAt: now,
      updatedAt: now,
    };
    await db.put('workspaces', workspace);
  } else {
    workspaces.sort((a, b) => a.createdAt - b.createdAt);
    workspace = workspaces[0];
  }

  let docs = await db.getAllFromIndex('workingDocuments', 'by-workspace', workspace.id);
  if (docs.length === 0) {
    const now = Date.now();
    const initialDoc: WorkingDocumentRecord = {
      id: createId('doc'),
      workspaceId: workspace.id,
      title: 'Araştırma Notlarım',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph' }],
      },
      pageSetup: { ...DEFAULT_PAGE_SETUP },
      wordCount: 0,
      charCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    await db.put('workingDocuments', initialDoc);
    workspace.activeDocumentId = initialDoc.id;
    await db.put('workspaces', workspace);
    docs = [initialDoc];
  }

  return { workspace, documents: docs };
}

export async function listWorkspaces(): Promise<WorkspaceRecord[]> {
  const db = await getStudioDb();
  const list = await db.getAll('workspaces');
  return list.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveWorkspace(ws: WorkspaceRecord): Promise<void> {
  const db = await getStudioDb();
  await db.put('workspaces', { ...ws, updatedAt: Date.now() });
}

export async function createWorkspace(name: string, defaultDocTitle: string): Promise<{
  workspace: WorkspaceRecord;
  initialDoc: WorkingDocumentRecord;
}> {
  const db = await getStudioDb();
  const now = Date.now();
  const workspace: WorkspaceRecord = {
    id: createId('ws'),
    name: name.trim() || 'Workspace',
    recentFiles: [],
    createdAt: now,
    updatedAt: now,
  };
  const initialDoc: WorkingDocumentRecord = {
    id: createId('doc'),
    workspaceId: workspace.id,
    title: defaultDocTitle,
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    pageSetup: { ...DEFAULT_PAGE_SETUP },
    wordCount: 0,
    charCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  workspace.activeDocumentId = initialDoc.id;
  await db.put('workspaces', workspace);
  await db.put('workingDocuments', initialDoc);
  return { workspace, initialDoc };
}

export async function listWorkingDocuments(workspaceId: string): Promise<WorkingDocumentRecord[]> {
  const db = await getStudioDb();
  const docs = await db.getAllFromIndex('workingDocuments', 'by-workspace', workspaceId);
  return docs.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveWorkingDocument(doc: WorkingDocumentRecord): Promise<void> {
  const db = await getStudioDb();
  await db.put('workingDocuments', { ...doc, updatedAt: Date.now() });
}

export async function softDeleteWorkingDocument(doc: WorkingDocumentRecord): Promise<TrashItemRecord> {
  const db = await getStudioDb();
  const trashItem: TrashItemRecord = {
    id: createId('trash'),
    workspaceId: doc.workspaceId,
    kind: 'working-document',
    title: doc.title,
    payload: doc,
    deletedAt: Date.now(),
  };
  await db.put('trash', trashItem);
  await db.delete('workingDocuments', doc.id);
  return trashItem;
}

export async function listTrashItems(workspaceId: string): Promise<TrashItemRecord[]> {
  const db = await getStudioDb();
  const items = await db.getAllFromIndex('trash', 'by-workspace', workspaceId);
  return items.sort((a, b) => b.deletedAt - a.deletedAt);
}

export async function restoreTrashItem(trashId: string): Promise<TrashItemRecord | null> {
  const db = await getStudioDb();
  const item = await db.get('trash', trashId);
  if (!item) return null;

  if (item.kind === 'working-document') {
    await db.put('workingDocuments', item.payload as WorkingDocumentRecord);
  } else if (item.kind === 'annotation') {
    await db.put('annotations', item.payload as PdfAnnotationRecord);
  } else if (item.kind === 'citation') {
    await db.put('citations', item.payload as SourceMetadata);
  }
  await db.delete('trash', trashId);
  return item;
}

export async function emptyWorkspaceTrash(workspaceId: string): Promise<void> {
  const db = await getStudioDb();
  const items = await db.getAllFromIndex('trash', 'by-workspace', workspaceId);
  const tx = db.transaction('trash', 'readwrite');
  for (const item of items) {
    await tx.store.delete(item.id);
  }
  await tx.done;
}

const MAX_SNAPSHOTS_PER_DOC = 30;

export async function saveDocumentSnapshot(
  doc: WorkingDocumentRecord,
  label: string,
): Promise<DocumentSnapshotRecord> {
  const db = await getStudioDb();
  const snap: DocumentSnapshotRecord = {
    id: createId('snap'),
    documentId: doc.id,
    workspaceId: doc.workspaceId,
    title: doc.title,
    label,
    content: structuredClone(doc.content),
    wordCount: doc.wordCount,
    createdAt: Date.now(),
  };
  await db.put('documentSnapshots', snap);

  // Prune old snapshots beyond cap
  const all = await db.getAllFromIndex('documentSnapshots', 'by-document', doc.id);
  all.sort((a, b) => b.createdAt - a.createdAt);
  for (const extra of all.slice(MAX_SNAPSHOTS_PER_DOC)) {
    await db.delete('documentSnapshots', extra.id);
  }
  return snap;
}

export async function listDocumentSnapshots(documentId: string): Promise<DocumentSnapshotRecord[]> {
  const db = await getStudioDb();
  const list = await db.getAllFromIndex('documentSnapshots', 'by-document', documentId);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveAnnotation(record: PdfAnnotationRecord): Promise<void> {
  const db = await getStudioDb();
  await db.put('annotations', record);
}

export async function deleteAnnotation(id: string): Promise<void> {
  const db = await getStudioDb();
  await db.delete('annotations', id);
}

export async function listAnnotations(workspaceId: string): Promise<PdfAnnotationRecord[]> {
  const db = await getStudioDb();
  const list = await db.getAllFromIndex('annotations', 'by-workspace', workspaceId);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveBookmark(record: BookmarkRecord): Promise<void> {
  const db = await getStudioDb();
  await db.put('bookmarks', record);
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await getStudioDb();
  await db.delete('bookmarks', id);
}

export async function listBookmarks(workspaceId: string): Promise<BookmarkRecord[]> {
  const db = await getStudioDb();
  const list = await db.getAllFromIndex('bookmarks', 'by-workspace', workspaceId);
  return list.sort((a, b) => a.pageNumber - b.pageNumber);
}

export async function saveCitation(record: SourceMetadata): Promise<void> {
  const db = await getStudioDb();
  await db.put('citations', { ...record, updatedAt: Date.now() });
}

export async function deleteCitation(id: string): Promise<void> {
  const db = await getStudioDb();
  await db.delete('citations', id);
}

export async function listCitations(workspaceId: string): Promise<SourceMetadata[]> {
  const db = await getStudioDb();
  const list = await db.getAllFromIndex('citations', 'by-workspace', workspaceId);
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveVocabularyCard(card: VocabularyCardRecord): Promise<void> {
  const db = await getStudioDb();
  await db.put('vocabulary', card);
}

export async function deleteVocabularyCard(id: string): Promise<void> {
  const db = await getStudioDb();
  await db.delete('vocabulary', id);
}

export async function listVocabularyCards(workspaceId: string): Promise<VocabularyCardRecord[]> {
  const db = await getStudioDb();
  const list = await db.getAllFromIndex('vocabulary', 'by-workspace', workspaceId);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveSourceBlob(blob: StoredSourceBlob): Promise<void> {
  const db = await getStudioDb();
  await db.put('sourceBlobs', blob);
}

export async function getSourceBlob(docId: string): Promise<StoredSourceBlob | undefined> {
  const db = await getStudioDb();
  return db.get('sourceBlobs', docId);
}

export async function listSourceBlobs(workspaceId: string): Promise<StoredSourceBlob[]> {
  const db = await getStudioDb();
  return db.getAllFromIndex('sourceBlobs', 'by-workspace', workspaceId);
}

export async function listLiteratureMatrices(workspaceId: string): Promise<LiteratureMatrixRecord[]> {
  const db = await getStudioDb();
  const list = await db.getAllFromIndex('literatureMatrices', 'by-workspace', workspaceId);
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveLiteratureMatrix(matrix: LiteratureMatrixRecord): Promise<void> {
  const db = await getStudioDb();
  await db.put('literatureMatrices', { ...matrix, updatedAt: Date.now() });
}

export async function listVisualBoards(workspaceId: string): Promise<VisualBoardRecord[]> {
  const db = await getStudioDb();
  const list = await db.getAllFromIndex('researchBoards', 'by-workspace', workspaceId);
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveVisualBoard(board: VisualBoardRecord): Promise<void> {
  const db = await getStudioDb();
  await db.put('researchBoards', { ...board, updatedAt: Date.now() });
}

export async function listIndexedLocalDocuments(workspaceId: string): Promise<IndexedLocalDocument[]> {
  const db = await getStudioDb();
  const list = await db.getAllFromIndex('folderIndex', 'by-workspace', workspaceId);
  return list.sort((a, b) => b.indexedAt - a.indexedAt);
}

export async function saveIndexedLocalDocument(doc: IndexedLocalDocument): Promise<void> {
  const db = await getStudioDb();
  await db.put('folderIndex', doc);
}

export async function clearIndexedLocalDocuments(workspaceId: string): Promise<void> {
  const db = await getStudioDb();
  const docs = await db.getAllFromIndex('folderIndex', 'by-workspace', workspaceId);
  const tx = db.transaction('folderIndex', 'readwrite');
  for (const d of docs) {
    await tx.store.delete(d.id);
  }
  await tx.done;
}

export interface PortableWorkspaceManifest {
  formatVersion: 1;
  exportedBy: string;
  exportedAt: number;
  includesSourceBlobs: boolean;
  workspace: WorkspaceRecord;
  workingDocuments: WorkingDocumentRecord[];
  snapshots: DocumentSnapshotRecord[];
  annotations: PdfAnnotationRecord[];
  bookmarks: BookmarkRecord[];
  citations: SourceMetadata[];
  vocabulary: VocabularyCardRecord[];
  literatureMatrices?: LiteratureMatrixRecord[];
  researchBoards?: VisualBoardRecord[];
  embeddedFiles: Array<{
    docId: string;
    name: string;
    mimeType: string;
    fileHash: string;
    archivePath: string;
  }>;
}

/**
 * Exports a complete portable `.antstudio.zip` workspace archive.
 * Users explicitly choose whether to bundle source PDF binaries.
 */
export async function exportWorkspaceArchive(
  workspaceId: string,
  includeSourceBlobs: boolean,
): Promise<Uint8Array> {
  const db = await getStudioDb();
  const workspace = await db.get('workspaces', workspaceId);
  if (!workspace) {
    throw new Error(`Workspace not found: ${workspaceId}`);
  }

  const [workingDocuments, snapshots, annotations, bookmarks, citations, vocabulary, literatureMatrices, researchBoards, blobs] =
    await Promise.all([
      db.getAllFromIndex('workingDocuments', 'by-workspace', workspaceId),
      db.getAllFromIndex('documentSnapshots', 'by-workspace', workspaceId),
      db.getAllFromIndex('annotations', 'by-workspace', workspaceId),
      db.getAllFromIndex('bookmarks', 'by-workspace', workspaceId),
      db.getAllFromIndex('citations', 'by-workspace', workspaceId),
      db.getAllFromIndex('vocabulary', 'by-workspace', workspaceId),
      db.getAllFromIndex('literatureMatrices', 'by-workspace', workspaceId),
      db.getAllFromIndex('researchBoards', 'by-workspace', workspaceId),
      includeSourceBlobs ? db.getAllFromIndex('sourceBlobs', 'by-workspace', workspaceId) : Promise.resolve([]),
    ]);

  const zip = new JSZip();
  const embeddedFiles: PortableWorkspaceManifest['embeddedFiles'] = [];

  if (includeSourceBlobs) {
    for (const blob of blobs) {
      const safeFile = sanitizeFilename(blob.name, 'source.pdf');
      const archivePath = `sources/${blob.docId}_${safeFile}`;
      zip.file(archivePath, new Uint8Array(blob.bytes));
      embeddedFiles.push({
        docId: blob.docId,
        name: blob.name,
        mimeType: blob.mimeType,
        fileHash: blob.fileHash,
        archivePath,
      });
    }
  }

  const manifest: PortableWorkspaceManifest = {
    formatVersion: 1,
    exportedBy: `${BRAND.name} ${BRAND.version}`,
    exportedAt: Date.now(),
    includesSourceBlobs: includeSourceBlobs,
    workspace,
    workingDocuments,
    snapshots,
    annotations,
    bookmarks,
    citations,
    vocabulary,
    literatureMatrices,
    researchBoards,
    embeddedFiles,
  };

  zip.file('workspace.json', JSON.stringify(manifest, null, 2));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/**
 * Safely restores a `.antstudio.zip` workspace backup after running Zip Bomb & Path Traversal guards.
 */
export async function importWorkspaceArchive(data: ArrayBuffer | Uint8Array): Promise<WorkspaceRecord> {
  const { zip } = await loadAndAuditZip(data);
  const manifestFile = zip.file('workspace.json');
  if (!manifestFile) {
    throw new Error('Invalid workspace backup: missing workspace.json');
  }

  const manifestText = await manifestFile.async('string');
  // Strip prototype-pollution keys (__proto__, constructor, prototype) during JSON parse
  const manifest = JSON.parse(manifestText, (key, value) =>
    key === '__proto__' || key === 'constructor' || key === 'prototype' ? undefined : value,
  ) as PortableWorkspaceManifest;
  if (!manifest || typeof manifest !== 'object' || manifest.formatVersion !== 1 || typeof manifest.workspace?.id !== 'string' || !manifest.workspace.id) {
    throw new Error('Unsupported or corrupted workspace manifest');
  }

  const asList = <T,>(val: unknown): T[] => (Array.isArray(val) ? (val as T[]) : []);

  // Pre-validate ALL embeddedFiles paths BEFORE opening or writing anything to IndexedDB (atomic rejection!)
  const embeddedFiles = asList<PortableWorkspaceManifest['embeddedFiles'][number]>(manifest.embeddedFiles);
  for (const fileMeta of embeddedFiles) {
    if (typeof fileMeta?.archivePath !== 'string') {
      throw new Error('Invalid workspace backup: malformed embedded file entry.');
    }
    assertSafeArchiveEntryPath(fileMeta.archivePath);
  }

  const db = await getStudioDb();
  // Assign a fresh workspace ID if collision would overwrite an existing workspace
  const existing = await db.get('workspaces', manifest.workspace.id);
  const targetWsId = existing ? createId('ws') : manifest.workspace.id;
  const safeWsName = String(manifest.workspace.name || 'Workspace').slice(0, 120);
  const restoredWs: WorkspaceRecord = {
    ...manifest.workspace,
    id: targetWsId,
    name: existing ? `${safeWsName} (Restored)` : safeWsName,
    updatedAt: Date.now(),
  };

  await db.put('workspaces', restoredWs);

  for (const doc of asList<WorkingDocumentRecord>(manifest.workingDocuments)) {
    await db.put('workingDocuments', {
      ...doc,
      id: existing ? createId('doc') : doc.id,
      workspaceId: targetWsId,
    });
  }
  for (const snap of asList<DocumentSnapshotRecord>(manifest.snapshots)) {
    await db.put('documentSnapshots', {
      ...snap,
      id: existing ? createId('snap') : snap.id,
      workspaceId: targetWsId,
    });
  }
  for (const ann of asList<PdfAnnotationRecord>(manifest.annotations)) {
    await db.put('annotations', {
      ...ann,
      id: existing ? createId('ann') : ann.id,
      workspaceId: targetWsId,
    });
  }
  for (const bm of asList<BookmarkRecord>(manifest.bookmarks)) {
    await db.put('bookmarks', {
      ...bm,
      id: existing ? createId('bm') : bm.id,
      workspaceId: targetWsId,
    });
  }
  for (const cit of asList<SourceMetadata>(manifest.citations)) {
    await db.put('citations', {
      ...cit,
      id: existing ? createId('cit') : cit.id,
      workspaceId: targetWsId,
    });
  }
  for (const card of asList<VocabularyCardRecord>(manifest.vocabulary)) {
    await db.put('vocabulary', {
      ...card,
      id: existing ? createId('voc') : card.id,
      workspaceId: targetWsId,
    });
  }
  for (const matrix of asList<LiteratureMatrixRecord>(manifest.literatureMatrices)) {
    await db.put('literatureMatrices', {
      ...matrix,
      id: existing ? createId('mat') : matrix.id,
      workspaceId: targetWsId,
    });
  }
  for (const board of asList<VisualBoardRecord>(manifest.researchBoards)) {
    await db.put('researchBoards', {
      ...board,
      id: existing ? createId('brd') : board.id,
      workspaceId: targetWsId,
    });
  }

  for (const fileMeta of asList<PortableWorkspaceManifest['embeddedFiles'][number]>(manifest.embeddedFiles)) {
    if (typeof fileMeta?.archivePath !== 'string') continue;
    assertSafeArchiveEntryPath(fileMeta.archivePath);
    const entry = zip.file(fileMeta.archivePath);
    if (!entry) continue;
    const rawBytes = await entry.async('uint8array');
    const copy = new ArrayBuffer(rawBytes.byteLength);
    new Uint8Array(copy).set(rawBytes);
    await db.put('sourceBlobs', {
      docId: existing ? createId('pdf') : fileMeta.docId,
      workspaceId: targetWsId,
      name: sanitizeFilename(String(fileMeta.name || 'source.pdf'), 'source.pdf'),
      mimeType: String(fileMeta.mimeType || 'application/pdf'),
      fileHash: String(fileMeta.fileHash || ''),
      bytes: copy,
      savedAt: Date.now(),
    });
  }

  return restoredWs;
}
