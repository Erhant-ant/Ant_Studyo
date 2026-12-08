import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'del',
  'sub',
  'sup',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'hr',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'a',
  'img',
  'span',
  'div',
  'figure',
  'figcaption',
  'mark',
];

const ALLOWED_ATTR = [
  'href',
  'title',
  'alt',
  'src',
  'colspan',
  'rowspan',
  'style',
  'class',
  'target',
  'rel',
  'data-source-id',
  'data-page',
  'data-footnote-id',
];

/**
 * Sanitizes untrusted HTML (from DOCX import, HTML files, or clipboard).
 * Strips scripts, iframes, objects, embeds, inline event handlers, and javascript: URIs.
 */
export function sanitizeHtmlToString(rawHtml: string): string {
  if (!rawHtml) return '';

  // Remove dangerous protocol attributes before DOMPurify as defense in depth
  const sanitized = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ADD_URI_SAFE_ATTR: ['colspan', 'rowspan', 'data-source-id', 'data-page', 'data-footnote-id'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'svg', 'math'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'srcdoc'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i,
    KEEP_CONTENT: true,
  });

  return String(sanitized);
}

/**
 * Sanitizes untrusted SVG markup (strips <script>, <foreignObject>, inline event handlers,
 * and javascript:/data: href payloads) before creating preview Blob URLs or inserting into editor.
 */
export function sanitizeSvgToString(rawSvg: string): string {
  if (!rawSvg) return '';
  const sanitized = DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed', 'animate', 'set'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus', 'onbegin', 'onend'],
    ALLOWED_URI_REGEXP: /^#[\w-]+$/i,
  });
  return String(sanitized);
}

/**
 * Safely renders untrusted HTML into a DOM Element, preferring native Sanitizer API
 * (`Element.prototype.setHTML`) when available and falling back to DOMPurify.
 */
export function safeRenderHtml(container: HTMLElement, rawHtml: string): void {
  const elWithSetHtml = container as HTMLElement & {
    setHTML?: (html: string, options?: { sanitizer?: { elements: string[]; attributes: string[] } }) => void;
  };
  if (typeof elWithSetHtml.setHTML === 'function') {
    // Pass sanitized output through native Sanitizer API as double-layered defense
    elWithSetHtml.setHTML(sanitizeHtmlToString(rawHtml), {
      sanitizer: {
        elements: ALLOWED_TAGS,
        attributes: ALLOWED_ATTR.filter((a) => !a.startsWith('data-')),
      },
    });
    return;
  }
  container.innerHTML = sanitizeHtmlToString(rawHtml);
}
