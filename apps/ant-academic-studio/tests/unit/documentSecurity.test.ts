import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  academicHtmlToMarkdown,
  exportAcademicDocx,
  importLocalDocument,
  markdownToAcademicHtml,
} from "../../src/core/documentCodec";
import {
  sanitizeAcademicHtml,
  sanitizeExportFilename,
  validateDocxZipSafety,
} from "../../src/core/documentSecurity";

async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read Blob"));
    reader.readAsArrayBuffer(blob);
  });
}

function makeMemoryFile(name: string, data: string | ArrayBuffer | Blob, type: string): File {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const file = new File([blob], name, { type });
  // Ensure arrayBuffer() & text() work uniformly in jsdom
  if (typeof file.arrayBuffer !== "function") {
    Object.defineProperty(file, "arrayBuffer", {
      value: async () =>
        data instanceof ArrayBuffer
          ? data
          : typeof data === "string"
            ? new TextEncoder().encode(data).buffer
            : await blobToArrayBuffer(blob),
    });
  }
  if (typeof file.text !== "function") {
    Object.defineProperty(file, "text", {
      value: async () => (typeof data === "string" ? data : await new Response(blob).text()),
    });
  }
  return file;
}

describe("documentSecurity and documentCodec", () => {
  it("strips XSS vectors while preserving valid academic HTML tags", () => {
    const dirty =
      '<h1>Yöntem</h1><p>Güç analizi <strong>R<sup>2</sup> = 0.64</strong></p><div onclick="evil()">Korunan metin</div><script>alert(1)</script><style>body{display:none}</style><img src="x" onerror="alert(2)"><iframe src="https://evil.test">framed</iframe>';
    const clean = sanitizeAcademicHtml(dirty);

    expect(clean).toContain("<h1>Yöntem</h1>");
    expect(clean).toContain("<strong>R<sup>2</sup> = 0.64</strong>");
    expect(clean).toContain("Korunan metin");
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("alert(1)");
    expect(clean).not.toContain("<style");
    expect(clean).not.toContain("display:none");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("framed");
  });

  it("rejects DOCX path traversal entries and XML DOCTYPE/ENTITY (XXE) payloads", async () => {
    const traversalZip = new JSZip();
    traversalZip.file("../escape.txt", "evil");
    traversalZip.file("word/document.xml", "<w:document/>");
    const traversalBuf = await traversalZip.generateAsync({ type: "arraybuffer" });
    await expect(validateDocxZipSafety(traversalBuf)).rejects.toThrow(/Unsafe ZIP entry path/i);

    const xxeZip = new JSZip();
    xxeZip.file(
      "word/document.xml",
      '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe "boom">]><w:document>&xxe;</w:document>',
    );
    const xxeBuf = await xxeZip.generateAsync({ type: "arraybuffer" });
    await expect(validateDocxZipSafety(xxeBuf)).rejects.toThrow(/DOCTYPE\/ENTITY/i);

    const noDocXmlZip = new JSZip();
    noDocXmlZip.file("readme.txt", "not a docx");
    const noDocBuf = await noDocXmlZip.generateAsync({ type: "arraybuffer" });
    await expect(validateDocxZipSafety(noDocBuf)).rejects.toThrow(/missing word\/document\.xml/i);
  });

  it("rejects high-compression zip-bomb archives before extraction", async () => {
    const bombZip = new JSZip();
    // 2 MB of repeated zeros compresses to ~2 KB (> 100x compression ratio)
    bombZip.file("word/document.xml", "0".repeat(2 * 1024 * 1024));
    const bombBuf = await bombZip.generateAsync({
      type: "arraybuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 9 },
    });
    await expect(validateDocxZipSafety(bombBuf)).rejects.toThrow(/compression ratio/i);
  });

  it("roundtrips Turkish Markdown and real exported DOCX cleanly", async () => {
    const md =
      "# Giriş\n\nİstanbul Üniversitesi **istatistiksel** bulguları.\n\n- Birinci madde\n- İkinci madde\n\n> Doğrudan alıntı örneği.";
    const html = markdownToAcademicHtml(md);
    expect(html).toContain("<h1>Giriş</h1>");
    expect(html).toContain("<strong>istatistiksel</strong>");
    expect(html).toContain("<blockquote>");

    const backToMd = academicHtmlToMarkdown(html);
    expect(backToMd).toContain("# Giriş");
    expect(backToMd).toContain("**istatistiksel**");

    // Export real .docx Blob and re-import through security guard + mammoth
    const docxBlob = await exportAcademicDocx("Türkçe Tez", html);
    const docxBuffer = await blobToArrayBuffer(docxBlob);
    await expect(validateDocxZipSafety(docxBuffer)).resolves.toBeUndefined();

    const importedDocx = await importLocalDocument(
      makeMemoryFile(
        "turkce-tez.docx",
        docxBuffer,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ),
    );
    expect(importedDocx.title).toBe("turkce-tez");
    expect(importedDocx.contentText).toContain("İstanbul Üniversitesi");
    expect(importedDocx.contentText).toContain("istatistiksel");
  });

  it("sanitizes Windows reserved device names and illegal export filename characters", () => {
    expect(sanitizeExportFilename("CON", ".docx")).toBe("doc-CON.docx");
    expect(sanitizeExportFilename("Tez: Bölüm 1 / <Taslak>*?", ".md")).toBe(
      "Tez Bölüm 1 Taslak.md",
    );
  });
});
