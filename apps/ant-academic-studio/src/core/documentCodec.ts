import type { IRunOptions } from "docx";
import {
  DOCX_SECURITY_LIMITS,
  sanitizeAcademicHtml,
  sanitizeExportFilename,
  validateDocxZipSafety,
} from "./documentSecurity";

export interface ImportedDocument {
  title: string;
  contentHtml: string;
  contentText: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripExtension(filename: string): string {
  return filename.replace(/\.(docx|md|markdown|txt)$/i, "").trim() || "Imported Document";
}

export function plainTextToAcademicHtml(plainText: string): string {
  const normalized = plainText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "<p></p>";
  const blocks = normalized
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  const rawHtml = blocks
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
  return sanitizeAcademicHtml(rawHtml);
}

function renderInlineMarkdown(line: string): string {
  let html = escapeHtml(line);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return html;
}

export function markdownToAcademicHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let listMode: "ul" | "ol" | null = null;

  const closeList = () => {
    if (listMode) {
      out.push(`</${listMode}>`);
      listMode = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }

    const h3 = line.match(/^###\s+(.+)$/);
    if (h3?.[1]) {
      closeList();
      out.push(`<h3>${renderInlineMarkdown(h3[1])}</h3>`);
      continue;
    }
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2?.[1]) {
      closeList();
      out.push(`<h2>${renderInlineMarkdown(h2[1])}</h2>`);
      continue;
    }
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1?.[1]) {
      closeList();
      out.push(`<h1>${renderInlineMarkdown(h1[1])}</h1>`);
      continue;
    }

    const quote = line.match(/^>\s+(.+)$/);
    if (quote?.[1]) {
      closeList();
      out.push(`<blockquote><p>${renderInlineMarkdown(quote[1])}</p></blockquote>`);
      continue;
    }

    const ul = line.match(/^[-*]\s+(.+)$/);
    if (ul?.[1]) {
      if (listMode !== "ul") {
        closeList();
        out.push("<ul>");
        listMode = "ul";
      }
      out.push(`<li>${renderInlineMarkdown(ul[1])}</li>`);
      continue;
    }

    const ol = line.match(/^\d+\.\s+(.+)$/);
    if (ol?.[1]) {
      if (listMode !== "ol") {
        closeList();
        out.push("<ol>");
        listMode = "ol";
      }
      out.push(`<li>${renderInlineMarkdown(ol[1])}</li>`);
      continue;
    }

    closeList();
    out.push(`<p>${renderInlineMarkdown(line)}</p>`);
  }

  closeList();
  return sanitizeAcademicHtml(out.join("") || "<p></p>");
}

export function htmlToPlainText(html: string): string {
  if (!html) return "";
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitizeAcademicHtml(html), "text/html");
  const blocks: string[] = [];

  for (const node of Array.from(doc.body.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent?.trim();
      if (txt) blocks.push(txt);
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === "ul" || tag === "ol") {
      const items = Array.from(el.querySelectorAll("li"))
        .map((li) => li.textContent?.trim() ?? "")
        .filter(Boolean);
      if (items.length > 0) blocks.push(items.join("\n"));
    } else {
      const txt = el.textContent?.trim();
      if (txt) blocks.push(txt);
    }
  }

  return blocks.join("\n\n");
}

function serializeInlineToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const inner = Array.from(el.childNodes).map(serializeInlineToMarkdown).join("");

  switch (tag) {
    case "strong":
    case "b":
      return `**${inner}**`;
    case "em":
    case "i":
      return `*${inner}*`;
    case "code":
      return `\`${inner}\``;
    case "br":
      return "\n";
    default:
      return inner;
  }
}

export function academicHtmlToMarkdown(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitizeAcademicHtml(html), "text/html");
  const blocks: string[] = [];

  for (const node of Array.from(doc.body.childNodes)) {
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const inner = Array.from(el.childNodes).map(serializeInlineToMarkdown).join("").trim();

    if (tag === "h1" && inner) blocks.push(`# ${inner}`);
    else if (tag === "h2" && inner) blocks.push(`## ${inner}`);
    else if (tag === "h3" && inner) blocks.push(`### ${inner}`);
    else if (tag === "blockquote" && inner) {
      blocks.push(
        inner
          .split("\n")
          .map((l) => `> ${l}`)
          .join("\n"),
      );
    } else if (tag === "ul") {
      const items = Array.from(el.querySelectorAll(":scope > li")).map(
        (li) => `- ${Array.from(li.childNodes).map(serializeInlineToMarkdown).join("").trim()}`,
      );
      if (items.length) blocks.push(items.join("\n"));
    } else if (tag === "ol") {
      const items = Array.from(el.querySelectorAll(":scope > li")).map(
        (li, idx) =>
          `${idx + 1}. ${Array.from(li.childNodes).map(serializeInlineToMarkdown).join("").trim()}`,
      );
      if (items.length) blocks.push(items.join("\n"));
    } else if (inner) {
      blocks.push(inner);
    }
  }

  return `${blocks.join("\n\n")}\n`;
}

export async function importLocalDocument(file: File): Promise<ImportedDocument> {
  const lower = file.name.toLowerCase();
  const title = stripExtension(file.name);

  if (lower.endsWith(".docx")) {
    const buffer = await file.arrayBuffer();
    await validateDocxZipSafety(buffer);
    const maybeNodeBuffer = (globalThis as { Buffer?: { from: (input: ArrayBuffer) => unknown } })
      .Buffer;
    const mammothInput = maybeNodeBuffer
      ? ({ arrayBuffer: buffer, buffer: maybeNodeBuffer.from(buffer) } as {
          arrayBuffer: ArrayBuffer;
        })
      : { arrayBuffer: buffer };
    const mammothMod = await import("mammoth");
    const mammothApi = mammothMod.default ?? mammothMod;
    const result = await mammothApi.convertToHtml(mammothInput);
    const contentHtml = sanitizeAcademicHtml(result.value || "<p></p>");
    const contentText = htmlToPlainText(contentHtml);
    return { title, contentHtml, contentText };
  }

  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    if (file.size > DOCX_SECURITY_LIMITS.MAX_TEXT_IMPORT_BYTES) {
      throw new Error("Markdown file exceeds maximum allowed size (10 MB).");
    }
    const raw = await file.text();
    const contentHtml = markdownToAcademicHtml(raw);
    const contentText = htmlToPlainText(contentHtml);
    return { title, contentHtml, contentText };
  }

  if (lower.endsWith(".txt")) {
    if (file.size > DOCX_SECURITY_LIMITS.MAX_TEXT_IMPORT_BYTES) {
      throw new Error("Text file exceeds maximum allowed size (10 MB).");
    }
    const raw = await file.text();
    const contentHtml = plainTextToAcademicHtml(raw);
    const contentText = htmlToPlainText(contentHtml);
    return { title, contentHtml, contentText };
  }

  throw new Error("Unsupported file format. Supported local formats: .docx, .md, .txt");
}

interface InlineStyle {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  superScript?: boolean;
  subScript?: boolean;
}

function collectDocxRunSpecs(node: Node, style: InlineStyle = {}): IRunOptions[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? "";
    if (!text) return [];
    return [
      {
        text,
        bold: Boolean(style.bold),
        italics: Boolean(style.italics),
        ...(style.underline ? { underline: {} } : {}),
        superScript: Boolean(style.superScript),
        subScript: Boolean(style.subScript),
      },
    ];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === "br") {
    return [{ break: 1 }];
  }

  const nextStyle: InlineStyle = {
    ...style,
    bold: style.bold || tag === "strong" || tag === "b",
    italics: style.italics || tag === "em" || tag === "i",
    underline: style.underline || tag === "u",
    superScript: style.superScript || tag === "sup",
    subScript: style.subScript || tag === "sub",
  };

  return Array.from(el.childNodes).flatMap((child) => collectDocxRunSpecs(child, nextStyle));
}

export async function exportAcademicDocx(title: string, html: string): Promise<Blob> {
  const { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } = await import(
    "docx"
  );
  const toRuns = (node: Node, style: InlineStyle = {}) =>
    collectDocxRunSpecs(node, style).map((spec) => new TextRun(spec));

  const parser = new DOMParser();
  const parsed = parser.parseFromString(sanitizeAcademicHtml(html), "text/html");
  const paragraphs = [
    new Paragraph({
      text: title.trim() || "Ant Academic Studio",
      heading: HeadingLevel.TITLE,
      spacing: { after: 240 },
    }),
  ];

  for (const node of Array.from(parsed.body.childNodes)) {
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === "h1" || tag === "h2" || tag === "h3") {
      const heading =
        tag === "h1"
          ? HeadingLevel.HEADING_1
          : tag === "h2"
            ? HeadingLevel.HEADING_2
            : HeadingLevel.HEADING_3;
      paragraphs.push(
        new Paragraph({
          heading,
          children: toRuns(el),
          spacing: { before: 240, after: 120 },
        }),
      );
    } else if (tag === "ul" || tag === "ol") {
      const items = Array.from(el.querySelectorAll(":scope > li"));
      items.forEach((li, index) => {
        const runs = toRuns(li);
        if (tag === "ul") {
          paragraphs.push(
            new Paragraph({
              bullet: { level: 0 },
              children: runs,
              spacing: { after: 80 },
            }),
          );
        } else {
          paragraphs.push(
            new Paragraph({
              children: [new TextRun({ text: `${index + 1}. ` }), ...runs],
              indent: { left: 360 },
              spacing: { after: 80 },
            }),
          );
        }
      });
    } else if (tag === "blockquote") {
      paragraphs.push(
        new Paragraph({
          children: toRuns(el, { italics: true }),
          indent: { left: 720 },
          spacing: { before: 120, after: 120 },
        }),
      );
    } else {
      const runs = toRuns(el);
      paragraphs.push(
        new Paragraph({
          children: runs,
          alignment: AlignmentType.LEFT,
          spacing: { after: 160, line: 360 },
        }),
      );
    }
  }

  const doc = new Document({
    creator: "Ant Academic Studio",
    title: title.trim() || "Ant Academic Studio",
    sections: [{ children: paragraphs }],
  });

  return Packer.toBlob(doc);
}

export function triggerLocalBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportDocumentFile(
  format: "docx" | "md" | "txt",
  title: string,
  contentHtml: string,
  contentText: string,
): Promise<string> {
  if (format === "docx") {
    const filename = sanitizeExportFilename(title, ".docx");
    const blob = await exportAcademicDocx(title, contentHtml);
    triggerLocalBlobDownload(blob, filename);
    return filename;
  }
  if (format === "md") {
    const filename = sanitizeExportFilename(title, ".md");
    const md = `# ${title.trim() || "Ant Academic Studio"}\n\n${academicHtmlToMarkdown(contentHtml)}`;
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    triggerLocalBlobDownload(blob, filename);
    return filename;
  }
  const filename = sanitizeExportFilename(title, ".txt");
  const blob = new Blob([`${title.trim()}\n\n${contentText}\n`], {
    type: "text/plain;charset=utf-8",
  });
  triggerLocalBlobDownload(blob, filename);
  return filename;
}
