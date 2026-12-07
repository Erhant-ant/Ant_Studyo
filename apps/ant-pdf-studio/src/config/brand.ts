/**
 * Centralized Product Branding Configuration
 * Update this single file to rename the product across the UI, exports,
 * backups, document titles, and extension integration.
 */
export const BRAND = {
  id: 'ant-pdf-studio',
  name: 'Ant PDF Studio',
  shortName: 'AntPDF',
  version: '1.0.1',
  projectFileExtension: '.antstudio.zip',
  projectMimeType: 'application/vnd.antpdfstudio.workspace+zip',
  dbName: 'ant_pdf_studio_db',
  dbVersion: 2,
  storagePrefix: 'ant_pdf_studio',
} as const;
