import type { JSONContent } from '@tiptap/core';

export type CitationStyle = 'apa7' | 'mla' | 'chicago' | 'harvard' | 'ieee' | 'vancouver';
export type ThemeMode = 'light' | 'dark' | 'system' | 'reading' | 'high-contrast';
export type AnnotationColor = 'yellow' | 'green' | 'blue' | 'pink' | 'orange';

export interface NormalizedRect {
  /** Normalized 0..1 coordinates relative to PDF page width/height */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SourceMetadata {
  id: string;
  workspaceId: string;
  fileName: string;
  fileHash: string;
  title?: string;
  authors: string[];
  year?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  publisher?: string;
  doi?: string;
  isbn?: string;
  url?: string;
  /** Tracks provenance so missing fields are never silently invented */
  verificationStatus: 'auto-detected' | 'verified' | 'manual';
  tags: string[];
  readingStatus: 'unread' | 'reading' | 'read';
  favorite: boolean;
  addedAt: number;
  updatedAt: number;
}

export interface SourceLinkPayload {
  sourceDocId: string;
  sourceDocName: string;
  fileHash: string;
  pageNumber: number;
  printedPageLabel?: string;
  rects: NormalizedRect[];
  quoteText: string;
  transferredAt: number;
  citationId?: string;
  citationLabel?: string;
}

export interface PdfAnnotationRecord {
  id: string;
  workspaceId: string;
  docId: string;
  docName: string;
  pageNumber: number;
  type: 'highlight' | 'underline' | 'note';
  color: AnnotationColor;
  selectedText: string;
  noteText: string;
  rects: NormalizedRect[];
  createdAt: number;
  updatedAt: number;
}

export interface BookmarkRecord {
  id: string;
  workspaceId: string;
  docId: string;
  docName: string;
  pageNumber: number;
  title: string;
  createdAt: number;
}

export interface PageSetupConfig {
  size: 'A4' | 'A5' | 'Letter';
  orientation: 'portrait' | 'landscape';
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  lineSpacing: number;
}

export interface WorkingDocumentRecord {
  id: string;
  workspaceId: string;
  title: string;
  content: JSONContent;
  pageSetup: PageSetupConfig;
  wordCount: number;
  charCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface DocumentSnapshotRecord {
  id: string;
  documentId: string;
  workspaceId: string;
  title: string;
  label: string;
  content: JSONContent;
  wordCount: number;
  createdAt: number;
}

export interface TrashItemRecord {
  id: string;
  workspaceId: string;
  kind: 'working-document' | 'annotation' | 'citation';
  title: string;
  payload: unknown;
  deletedAt: number;
}

export interface VocabularyCardRecord {
  id: string;
  workspaceId: string;
  word: string;
  baseForm: string;
  partOfSpeech: string;
  turkishMeaning: string;
  pronunciation?: string;
  example?: string;
  synonyms: string[];
  category: string;
  sourceDocName?: string;
  sourcePage?: number;
  createdAt: number;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  activeDocumentId?: string;
  recentFiles: Array<{
    docId: string;
    name: string;
    fileHash: string;
    lastPage: number;
    openedAt: number;
  }>;
  createdAt: number;
  updatedAt: number;
}

export interface StoredSourceBlob {
  docId: string;
  workspaceId: string;
  name: string;
  mimeType: string;
  fileHash: string;
  bytes: ArrayBuffer;
  savedAt: number;
}

export interface LiteratureMatrixColumn {
  id: string;
  label: string;
}

export interface LiteratureMatrixRow {
  id: string;
  cells: Record<string, string>;
  sourceDocId?: string;
  sourceDocName?: string;
  sourcePage?: number;
  createdAt: number;
  updatedAt: number;
}

export interface LiteratureMatrixRecord {
  id: string;
  workspaceId: string;
  name: string;
  columns: LiteratureMatrixColumn[];
  rows: LiteratureMatrixRow[];
  createdAt: number;
  updatedAt: number;
}

export interface VisualBoardCard {
  id: string;
  kind: 'quote' | 'note' | 'hypothesis' | 'group';
  title: string;
  body: string;
  color: 'blue' | 'amber' | 'green' | 'pink' | 'slate';
  x: number;
  y: number;
  width: number;
  height: number;
  sourceLink?: SourceLinkPayload;
}

export interface VisualBoardEdge {
  id: string;
  fromCardId: string;
  toCardId: string;
  label: string;
}

export interface VisualBoardRecord {
  id: string;
  workspaceId: string;
  name: string;
  cards: VisualBoardCard[];
  edges: VisualBoardEdge[];
  createdAt: number;
  updatedAt: number;
}

export interface IndexedLocalDocument {
  id: string;
  workspaceId: string;
  folderLabel: string;
  fileName: string;
  relativePath: string;
  formatId: string;
  title: string;
  author: string;
  fileSize: number;
  lastModified: number;
  pageCount: number;
  pages: Array<{ pageNumber: number; text: string }>;
  fullText: string;
  indexedAt: number;
}

export const DEFAULT_PAGE_SETUP: PageSetupConfig = {
  size: 'A4',
  orientation: 'portrait',
  marginTopMm: 25,
  marginBottomMm: 25,
  marginLeftMm: 25,
  marginRightMm: 25,
  lineSpacing: 1.5,
};
