import DOMPurify from "dompurify";

export const DOCX_SECURITY_LIMITS = {
  MAX_ARCHIVE_BYTES: 25 * 1024 * 1024, // 25 MB compressed
  MAX_FILES: 500,
  MAX_UNCOMPRESSED_BYTES: 50 * 1024 * 1024, // 50 MB total uncompressed
  MAX_COMPRESSION_RATIO: 100,
  MAX_TEXT_IMPORT_BYTES: 10 * 1024 * 1024, // 10 MB plain text / markdown
} as const;

const ALLOWED_ACADEMIC_TAGS = [
  "p",
  "h1",
  "h2",
  "h3",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "sub",
  "sup",
  "ul",
  "ol",
  "li",
  "blockquote",
  "br",
  "code",
  "pre",
];

const WINDOWS_RESERVED = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

const FORBIDDEN_ACADEMIC_TAGS = [
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "form",
  "svg",
  "math",
  "template",
  "noscript",
];

const UNWRAP_SAFE_CONTAINER_TAGS = [
  "a",
  "span",
  "div",
  "section",
  "article",
  "table",
  "thead",
  "tbody",
  "tr",
  "td",
  "th",
];

/**
 * Sanitizes untrusted HTML (from imported DOCX or Markdown) strictly to an academic
 * formatting allowlist. Strips all scripts, event handlers, iframes, styles, and data URIs
 * (including their payloads), while preserving safe text inside academic tags and benign containers.
 * Uses native Sanitizer API (`Element.prototype.setHTML`) when present, with strict
 * DOMPurify parity fallback for environments without native Sanitizer API (e.g., jsdom).
 */
export function sanitizeAcademicHtml(rawHtml: string): string {
  if (!rawHtml) return "";

  if (typeof document !== "undefined" && "setHTML" in Element.prototype) {
    try {
      const container = document.createElement("div") as HTMLDivElement & {
        setHTML?: (
          input: string,
          opts?: {
            sanitizer?: {
              elements?: string[];
              replaceWithChildrenElements?: string[];
              attributes?: string[];
            };
          },
        ) => void;
      };
      if (typeof container.setHTML === "function") {
        container.setHTML(rawHtml, {
          sanitizer: {
            elements: ALLOWED_ACADEMIC_TAGS,
            replaceWithChildrenElements: UNWRAP_SAFE_CONTAINER_TAGS,
            attributes: [],
          },
        });
        return container.innerHTML;
      }
    } catch {
      // Fall back to DOMPurify if native Sanitizer config shape differs
    }
  }

  return DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: ALLOWED_ACADEMIC_TAGS,
    ALLOWED_ATTR: [],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: true,
    FORBID_TAGS: FORBIDDEN_ACADEMIC_TAGS,
    FORBID_CONTENTS: FORBIDDEN_ACADEMIC_TAGS,
  });
}

/**
 * Validates a `.docx` ZIP container BEFORE handing it to any XML/document parser.
 * Blocks zip bombs, path traversal entries, excessive entry counts, and XML XXE/DOCTYPE entities.
 */
export async function validateDocxZipSafety(buffer: ArrayBuffer): Promise<void> {
  if (buffer.byteLength === 0) {
    throw new Error("DOCX archive is empty.");
  }
  if (buffer.byteLength > DOCX_SECURITY_LIMITS.MAX_ARCHIVE_BYTES) {
    throw new Error("DOCX archive exceeds maximum allowed size (25 MB).");
  }

  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(buffer);
  const entryNames = Object.keys(zip.files);

  if (entryNames.length === 0) {
    throw new Error("DOCX archive contains no entries.");
  }
  if (entryNames.length > DOCX_SECURITY_LIMITS.MAX_FILES) {
    throw new Error("DOCX archive exceeds maximum allowed entry count (500).");
  }

  let hasWordDocumentXml = false;
  let totalUncompressedBytes = 0;

  for (const name of entryNames) {
    if (
      name.includes("\0") ||
      name.includes("..") ||
      name.startsWith("/") ||
      name.startsWith("\\") ||
      /^[a-zA-Z]:/.test(name)
    ) {
      throw new Error(`Unsafe ZIP entry path rejected: ${name}`);
    }

    if (name === "word/document.xml") {
      hasWordDocumentXml = true;
    }

    const entry = zip.files[name];
    if (!entry || entry.dir) continue;

    const bytes = await entry.async("uint8array");
    totalUncompressedBytes += bytes.byteLength;

    if (totalUncompressedBytes > DOCX_SECURITY_LIMITS.MAX_UNCOMPRESSED_BYTES) {
      throw new Error("DOCX uncompressed content exceeds safety limit (50 MB).");
    }

    if (name.endsWith(".xml") || name.endsWith(".rels")) {
      const sample = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 65536));
      if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(sample)) {
        throw new Error(`Unsafe XML DOCTYPE/ENTITY declaration rejected in ${name}.`);
      }
    }
  }

  const ratio = totalUncompressedBytes / Math.max(1, buffer.byteLength);
  if (ratio > DOCX_SECURITY_LIMITS.MAX_COMPRESSION_RATIO) {
    throw new Error("DOCX compression ratio exceeds zip-bomb safety threshold.");
  }

  if (!hasWordDocumentXml) {
    throw new Error("Invalid DOCX archive: missing word/document.xml.");
  }
}

/**
 * Produces a Windows-safe export filename while preserving Turkish Unicode letters.
 */
export function sanitizeExportFilename(
  rawTitle: string,
  extension: ".docx" | ".md" | ".txt",
): string {
  const withoutControl = Array.from(rawTitle)
    .map((ch) => (ch.charCodeAt(0) < 32 ? " " : ch))
    .join("");
  const cleaned = withoutControl
    .replace(/[<>:"/\\|?*]/g, " ")
    .replace(/\.{2,}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.+$/, "");

  let base = cleaned.slice(0, 80).trim() || "ant-academic-draft";
  const upperStem = base.split(".")[0]?.toUpperCase() ?? "";
  if (WINDOWS_RESERVED.has(upperStem)) {
    base = `doc-${base}`;
  }

  return `${base}${extension}`;
}
