import type { LoadedPdfDocument } from '../core/pdf/pdfViewerEngine';
import type { NormalizedRect, SourceLinkPayload } from '../core/storage/types';

export type SidebarTabId =
  | 'thumbnails'
  | 'outline'
  | 'bookmarks'
  | 'search'
  | 'annotations'
  | 'sources'
  | 'vocabulary'
  | 'workspaces';

export type ViewerLayoutMode = 'continuous' | 'single' | 'two-page';
export type EditorViewMode = 'paginated' | 'continuous';
export type StudioLayoutMode = 'split' | 'focus-editor';

export type TransferTarget =
  | { kind: 'cursor' }
  | { kind: 'end' }
  | { kind: 'start' }
  | { kind: 'heading'; headingIndex: number }
  | { kind: 'new-doc' };

export interface OpenDocumentTab {
  docId: string;
  name: string;
  formatId: string;
  mimeType: string;
  fileHash: string;
  /** Raw bytes retained for PDF tools & optional workspace backup */
  bytes: Uint8Array;
  pdf?: LoadedPdfDocument;
  /** Preview text/HTML/dataUrl for non-PDF formats */
  previewText?: string;
  previewHtml?: string;
  previewImageUrl?: string;
  previewTableRows?: string[][];
  currentPage: number;
  zoom: number;
  rotation: number;
  openedAt: number;
}

export interface ActiveHighlightPulse {
  docId: string;
  pageNumber: number;
  rects: NormalizedRect[];
  nonce: number;
}

export interface TransferRequest {
  mode: 'plain' | 'with-source' | 'quote' | 'footnote' | 'image' | 'table';
  text?: string;
  imageDataUrl?: string;
  tableRows?: string[][];
  sourceLink?: SourceLinkPayload;
  target: TransferTarget;
}

export interface EditorHeadingItem {
  index: number;
  level: number;
  text: string;
  pos: number;
}
