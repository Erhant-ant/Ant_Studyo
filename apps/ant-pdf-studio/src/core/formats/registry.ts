export type FormatCategory =
  | 'pdf'
  | 'office-text'
  | 'spreadsheet'
  | 'presentation'
  | 'ebook'
  | 'image'
  | 'academic'
  | 'project';

export interface FormatCapabilities {
  open: boolean;
  view: boolean;
  selectText: boolean;
  extractText: boolean;
  edit: boolean;
  convert: boolean;
  export: boolean;
  search: boolean;
  readMetadata: boolean;
  preserveStructure: 'full' | 'partial' | 'none';
}

export interface FormatAdapterDescriptor {
  id: string;
  name: string;
  category: FormatCategory;
  extensions: string[];
  mimeTypes: string[];
  implemented: boolean;
  plannedPhase?: string;
  capabilities: FormatCapabilities;
  notes: string;
}

const BUILTIN_FORMATS: FormatAdapterDescriptor[] = [
  {
    id: 'pdf',
    name: 'PDF Document',
    category: 'pdf',
    extensions: ['.pdf'],
    mimeTypes: ['application/pdf'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: true,
      preserveStructure: 'partial',
    },
    notes: 'Virtualized viewer, smart text transfer, annotations, merge/split/rotate/watermark/metadata tools.',
  },
  {
    id: 'docx',
    name: 'Word Document (DOCX)',
    category: 'office-text',
    extensions: ['.docx'],
    mimeTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: true,
      preserveStructure: 'partial',
    },
    notes: 'True editable OOXML import/export with compatibility Conversion Report.',
  },
  {
    id: 'markdown',
    name: 'Markdown',
    category: 'office-text',
    extensions: ['.md', '.markdown'],
    mimeTypes: ['text/markdown'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: false,
      preserveStructure: 'full',
    },
    notes: 'Full import, editing, and export to DOCX/PDF/HTML/TXT.',
  },
  {
    id: 'txt',
    name: 'Plain Text',
    category: 'office-text',
    extensions: ['.txt'],
    mimeTypes: ['text/plain'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: false,
      preserveStructure: 'full',
    },
    notes: 'Full UTF-8 text editing and export.',
  },
  {
    id: 'html',
    name: 'HTML Document (Sanitized)',
    category: 'office-text',
    extensions: ['.html', '.htm'],
    mimeTypes: ['text/html'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: false,
      preserveStructure: 'partial',
    },
    notes: 'Strictly sanitized (scripts/iframes stripped) before rendering or editing.',
  },
  {
    id: 'image',
    name: 'Raster & Vector Images',
    category: 'image',
    extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg'],
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp', 'image/svg+xml'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: false,
      extractText: false,
      edit: false,
      convert: true,
      export: true,
      search: false,
      readMetadata: false,
      preserveStructure: 'full',
    },
    notes: 'View, insert into editor, and convert images to PDF. OCR planned in Phase 5.',
  },
  {
    id: 'bibtex',
    name: 'BibTeX References',
    category: 'academic',
    extensions: ['.bib'],
    mimeTypes: ['application/x-bibtex'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: true,
      preserveStructure: 'full',
    },
    notes: 'Academic reference import/export compatible with Zotero.',
  },
  {
    id: 'ris',
    name: 'RIS References',
    category: 'academic',
    extensions: ['.ris'],
    mimeTypes: ['application/x-research-info-systems'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: true,
      preserveStructure: 'full',
    },
    notes: 'RIS academic reference interchange.',
  },
  {
    id: 'csl-json',
    name: 'CSL-JSON References',
    category: 'academic',
    extensions: ['.json'],
    mimeTypes: ['application/json', 'application/vnd.citationstyles.csl+json'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: true,
      export: true,
      search: true,
      readMetadata: true,
      preserveStructure: 'full',
    },
    notes: 'CSL-JSON citation import/export.',
  },
  {
    id: 'antstudio-workspace',
    name: 'Ant Studio Workspace Archive',
    category: 'project',
    extensions: ['.antstudio.zip'],
    mimeTypes: ['application/vnd.antpdfstudio.workspace+zip', 'application/zip'],
    implemented: true,
    capabilities: {
      open: true,
      view: true,
      selectText: true,
      extractText: true,
      edit: true,
      convert: false,
      export: true,
      search: true,
      readMetadata: true,
      preserveStructure: 'full',
    },
    notes: 'Portable workspace backup with Zip Bomb validation.',
  },
];

class FormatAdapterRegistry {
  private adapters = new Map<string, FormatAdapterDescriptor>();

  constructor() {
    for (const adapter of BUILTIN_FORMATS) {
      this.adapters.set(adapter.id, adapter);
    }
  }

  register(adapter: FormatAdapterDescriptor): void {
    this.adapters.set(adapter.id, adapter);
  }

  listAll(): FormatAdapterDescriptor[] {
    return Array.from(this.adapters.values());
  }

  getById(id: string): FormatAdapterDescriptor | undefined {
    return this.adapters.get(id);
  }

  detectFormat(filename: string, bytes?: Uint8Array): FormatAdapterDescriptor | null {
    const lower = filename.toLowerCase();

    // Check magic bytes first for PDF and ZIP
    if (bytes && bytes.length >= 5) {
      const header = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
      if (header === '%PDF-') {
        return this.adapters.get('pdf') ?? null;
      }
    }

    if (lower.endsWith('.antstudio.zip')) {
      return this.adapters.get('antstudio-workspace') ?? null;
    }

    for (const adapter of this.adapters.values()) {
      if (adapter.extensions.some((ext) => lower.endsWith(ext))) {
        return adapter;
      }
    }
    return null;
  }

  getSupportedFileAcceptString(): string {
    return this.listAll()
      .filter((a) => a.implemented)
      .flatMap((a) => a.extensions)
      .join(',');
  }
}

export const formatRegistry = new FormatAdapterRegistry();
