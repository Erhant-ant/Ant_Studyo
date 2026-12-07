import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  rgb,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { getBundledUnicodeFonts } from './fontLoader';

export type PdfFormFieldKind = 'text' | 'checkbox' | 'dropdown' | 'radio' | 'option-list';

export interface PdfFormFieldDescriptor {
  name: string;
  kind: PdfFormFieldKind;
  value: string | boolean;
  options: string[];
  required: boolean;
  readOnly: boolean;
}

export interface NewFormFieldSpec {
  name: string;
  label: string;
  kind: 'text' | 'checkbox' | 'dropdown' | 'radio' | 'date' | 'signature';
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  options?: string[];
  required?: boolean;
}

/**
 * Reads all interactive AcroForm fields from an opened PDF document.
 */
export async function inspectPdfFormFields(pdfBytes: Uint8Array): Promise<PdfFormFieldDescriptor[]> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const form = doc.getForm();
  const fields = form.getFields();
  const descriptors: PdfFormFieldDescriptor[] = [];

  for (const field of fields) {
    const name = field.getName();
    const readOnly = field.isReadOnly();
    const required = field.isRequired();

    if (field instanceof PDFTextField) {
      descriptors.push({
        name,
        kind: 'text',
        value: field.getText() ?? '',
        options: [],
        required,
        readOnly,
      });
    } else if (field instanceof PDFCheckBox) {
      descriptors.push({
        name,
        kind: 'checkbox',
        value: field.isChecked(),
        options: [],
        required,
        readOnly,
      });
    } else if (field instanceof PDFDropdown) {
      const sel = field.getSelected();
      descriptors.push({
        name,
        kind: 'dropdown',
        value: sel[0] ?? '',
        options: field.getOptions(),
        required,
        readOnly,
      });
    } else if (field instanceof PDFRadioGroup) {
      descriptors.push({
        name,
        kind: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
        required,
        readOnly,
      });
    } else if (field instanceof PDFOptionList) {
      const sel = field.getSelected();
      descriptors.push({
        name,
        kind: 'option-list',
        value: sel[0] ?? '',
        options: field.getOptions(),
        required,
        readOnly,
      });
    }
  }
  return descriptors;
}

/**
 * Validates required fields and applies updated form values to a non-destructive copy of the PDF.
 * Optionally flattens the form so values become permanent non-editable page content.
 */
export async function fillPdfFormFields(
  pdfBytes: Uint8Array,
  values: Record<string, string | boolean>,
  options: { flatten?: boolean; validateRequired?: boolean } = {},
): Promise<{ bytes: Uint8Array; missingRequired: string[] }> {
  const doc = await PDFDocument.load(pdfBytes);
  doc.registerFontkit(fontkit);
  const { regular } = await getBundledUnicodeFonts();
  const font = await doc.embedFont(regular);
  const form = doc.getForm();
  const missingRequired: string[] = [];

  for (const field of form.getFields()) {
    const name = field.getName();
    const incoming = values[name];

    if (field instanceof PDFTextField) {
      const strVal = typeof incoming === 'string' ? incoming : field.getText() ?? '';
      if (options.validateRequired && field.isRequired() && !strVal.trim()) {
        missingRequired.push(name);
      }
      if (typeof incoming === 'string') {
        field.setText(incoming);
      }
    } else if (field instanceof PDFCheckBox) {
      if (typeof incoming === 'boolean') {
        if (incoming) field.check();
        else field.uncheck();
      }
      if (options.validateRequired && field.isRequired() && !field.isChecked()) {
        missingRequired.push(name);
      }
    } else if (field instanceof PDFDropdown) {
      if (typeof incoming === 'string' && incoming && field.getOptions().includes(incoming)) {
        field.select(incoming);
      }
      if (options.validateRequired && field.isRequired() && field.getSelected().length === 0) {
        missingRequired.push(name);
      }
    } else if (field instanceof PDFRadioGroup) {
      if (typeof incoming === 'string' && incoming && field.getOptions().includes(incoming)) {
        field.select(incoming);
      }
      if (options.validateRequired && field.isRequired() && !field.getSelected()) {
        missingRequired.push(name);
      }
    }
  }

  form.updateFieldAppearances(font);
  if (options.flatten) {
    form.flatten();
  }
  const bytes = await doc.save();
  return { bytes, missingRequired };
}

/**
 * Adds new interactive AcroForm fields (text, checkbox, dropdown, radio, date, signature box)
 * onto an existing PDF (or creates a fresh A4 form PDF if sourceBytes is null).
 */
export async function addFormFieldsToPdf(
  sourceBytes: Uint8Array | null,
  specs: NewFormFieldSpec[],
): Promise<Uint8Array> {
  const doc = sourceBytes ? await PDFDocument.load(sourceBytes) : await PDFDocument.create();
  if (doc.getPageCount() === 0) {
    doc.addPage([595.28, 841.89]);
  }
  doc.registerFontkit(fontkit);
  const { regular, bold } = await getBundledUnicodeFonts();
  const fontReg = await doc.embedFont(regular);
  const fontBold = await doc.embedFont(bold);
  const form = doc.getForm();
  const pages = doc.getPages();

  for (const spec of specs) {
    const page = pages[Math.max(0, Math.min(pages.length - 1, spec.pageNumber - 1))];
    const fieldName = spec.name.trim() || `field_${Date.now()}`;

    // Draw crisp field label above box
    if (spec.label.trim()) {
      page.drawText(`${spec.label.trim()}${spec.required ? ' *' : ''}`, {
        x: spec.x,
        y: spec.y + spec.height + 5,
        size: 9.5,
        font: fontBold,
        color: rgb(0.12, 0.16, 0.24),
      });
    }

    if (spec.kind === 'checkbox') {
      const cb = form.createCheckBox(fieldName);
      if (spec.required) cb.enableRequired();
      cb.addToPage(page, {
        x: spec.x,
        y: spec.y,
        width: Math.max(14, Math.min(28, spec.width)),
        height: Math.max(14, Math.min(28, spec.height)),
      });
    } else if (spec.kind === 'dropdown') {
      const dd = form.createDropdown(fieldName);
      if (spec.required) dd.enableRequired();
      dd.addOptions(spec.options && spec.options.length > 0 ? spec.options : ['Seçenek 1', 'Seçenek 2']);
      dd.addToPage(page, {
        x: spec.x,
        y: spec.y,
        width: Math.max(80, spec.width),
        height: Math.max(20, spec.height),
      });
    } else if (spec.kind === 'radio') {
      const rg = form.createRadioGroup(fieldName);
      if (spec.required) rg.enableRequired();
      const opts = spec.options && spec.options.length > 0 ? spec.options : ['Evet', 'Hayır'];
      opts.forEach((opt, idx) => {
        const ox = spec.x + idx * 95;
        rg.addOptionToPage(opt, page, { x: ox, y: spec.y, width: 16, height: 16 });
        page.drawText(opt, { x: ox + 22, y: spec.y + 4, size: 9, font: fontReg, color: rgb(0.15, 0.18, 0.24) });
      });
    } else {
      const tf = form.createTextField(fieldName);
      if (spec.required) tf.enableRequired();
      if (spec.kind === 'date') {
        tf.setText('YYYY-AA-GG');
      } else if (spec.kind === 'signature') {
        tf.setText('');
      }
      tf.addToPage(page, {
        x: spec.x,
        y: spec.y,
        width: Math.max(90, spec.width),
        height: Math.max(20, spec.height),
      });
    }
  }

  form.updateFieldAppearances(fontReg);
  return doc.save();
}

export function exportFormFieldsToCsv(fields: PdfFormFieldDescriptor[]): string {
  const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = fields.map((f) =>
    [f.name, f.kind, String(f.value), f.required ? 'true' : 'false'].map(esc).join(','),
  );
  return `\uFEFFFieldName,Type,Value,Required\n${rows.join('\n')}\n`;
}
