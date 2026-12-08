<div align="center">
  <h1>Ant PDF Studio</h1>
  <p>
    <strong>Free, 100% Offline Adobe Acrobat Pro Alternative • Direct In-Place PDF Text &amp; Table Editor • Turkish UYAP (<code>.udf</code>) Viewer, Editor &amp; Converter • Word DOCX Studio • Offline TR+EN OCR</strong>
  </p>

  <p>
    <a href="README.md"><strong>🇬🇧 English (Primary)</strong></a>
    &nbsp;|&nbsp;
    <a href="README.tr.md">🇹🇷 Türkçe</a>
    &nbsp;|&nbsp;
    <a href="../../README.md">🏠 Back to Ant_Studyo Suite</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Version-v1.1.0-22C55E?style=for-the-badge" alt="Version v1.1.0" />
    <img src="https://img.shields.io/badge/Offline-100%25%20Local-0EA5E9?style=for-the-badge" alt="100% Offline" />
    <img src="https://img.shields.io/badge/Browser-Edge%20%7C%20Chrome%20%7C%20Firefox%20MV3-7C3AED?style=for-the-badge" alt="Edge Chrome Firefox MV3" />
    <img src="https://img.shields.io/badge/UYAP%20.UDF-Open%20%7C%20Edit%20%7C%20Export-10B981?style=for-the-badge" alt="UYAP UDF Support" />
    <img src="https://img.shields.io/badge/Tests-68%20Unit%20%2B%2023%20Edge%20E2E-151D2B?style=for-the-badge" alt="68 Unit + 23 Edge E2E Tests" />
    <img src="https://img.shields.io/badge/Security-0%20CVEs-22C55E?style=for-the-badge" alt="0 CVEs" />
  </p>
</div>

---

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/store-studio-dark-en.png" alt="Ant PDF Studio Dark Mode English Split Screen" width="100%" />
      <br/><sub><b>English • Dark Theme</b> — Split PDF Editor + Word DOCX Research Studio</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/store-studio-split-tr.png" alt="Ant PDF Studio Light Mode Turkish Split Screen" width="100%" />
      <br/><sub><b>Türkçe • Light Theme</b> — Direct PDF Editing, UYAP .UDF &amp; Academic Citations</sub>
    </td>
  </tr>
</table>

---

## 🌟 Why People Switch to Ant PDF Studio

Stop paying monthly subscriptions to **Adobe Acrobat Pro**, **Foxit**, or **Smallpdf**, and stop uploading confidential legal, medical, or academic files to ad-filled websites.

**Ant PDF Studio** runs **100% offline inside your browser** (as a **Microsoft Edge / Chrome / Firefox Manifest V3 extension** or local web app):

- ✅ **Edit PDF Text, Tables & Images Directly (No DOCX Conversion!):** Surgically rewrites real PDF `/Contents` (`BT..ET`/`Tj`/`TJ`) streams with full Unicode font embedding — never faked with white rectangles over selectable text.
- ✅ **Full Turkish UYAP (`.udf`) Support:** Open `.udf` court petitions and official documents, edit text/styles/tables freely, detect `sign.sgn` electronic signatures automatically, and export back to genuine `.udf` (`format_id="1.8"`) OR to `.pdf`, `.docx`, `.odt`, `.rtf`, `.epub`, `.html`, `.md`, `.txt`.
- ✅ **100% Offline OCR (Turkish + English):** Bundled local `tesseract.js` WASM engine turns scanned PDFs and photos into searchable PDFs with zero internet connection.
- ✅ **Zero Subscriptions • Zero Accounts • Zero Watermarks • Zero Cloud Uploads.**

---

## 🖼️ Visual How-To Guide (Anyone Can Use It!)

<div align="center">
  <img src="docs/assets/ant-pdf-studio-workflow-en.svg" alt="Ant PDF Studio 3 Everyday Visual Workflows" width="100%" />
</div>

---

## 📊 Comparison: Ant PDF Studio vs. Paid & Online PDF Tools

| Feature | **Ant PDF Studio (Free)** | Adobe Acrobat Pro (Paid) | Smallpdf / iLovePDF (Online) | UYAP Editor (Java) |
| :--- | :---: | :---: | :---: | :---: |
| **Price & Subscription** | **\$0 Forever (Open Source)** | Paid Monthly Subscription | Freemium / Daily Limits | Free (Java Required) |
| **100% Offline (Files Stay on Your PC)** | ✅ Yes | ✅ Yes | ❌ Cloud Uploads | ✅ Yes |
| **Edit Existing PDF Text & Tables Directly** | ✅ Yes (Real Stream Rewrite) | ✅ Yes | ⚠️ Limited / Watermark | ❌ No |
| **Open, Edit & Convert UYAP `.udf` Files** | ✅ Yes (`.udf`, `.pdf`, `.docx`, etc.) | ❌ No | ❌ No | ✅ `.udf` Only (Requires Java) |
| **Offline TR + EN OCR (Searchable PDF)** | ✅ Yes (Local WASM) | ✅ Paid Only | ⚠️ Paid / Cloud | ❌ No |
| **Word-Like Split Editor & Clickable Citations** | ✅ Yes (APA/MLA/IEEE + DOCX) | ❌ No | ❌ No | ❌ No |
| **Verified Physical Redaction + PII Scanner** | ✅ Yes (T.C. Kimlik, IBAN, Cards) | ✅ Paid Only | ❌ No | ❌ No |
| **Zero Ads, Zero Watermarks, Zero Sign-In** | ✅ Yes | ❌ Account Required | ❌ Ads & Limits | ✅ Yes |

---

## 🚀 Easy Installation Guide (2 Minutes — No Coding Skills Needed!)

```mermaid
flowchart LR
    A["1. Install Node.js 20+<br/>(Free official installer)"] --> B["2. Download Ant_Studyo<br/>(ZIP or git clone)"]
    B --> C{"Choose how you want<br/>to open it"}
    C --> D["Option A: Browser Extension<br/>npm install → npm run build<br/>Load dist/ in Edge/Chrome"]
    C --> E["Option B: Instant Web App<br/>npm install → npm run dev<br/>Open localhost:5173"]
```

### Step-by-Step Instructions

1. **Install [Node.js 20+](https://nodejs.org/)** *(one-time free installer — click Next → Next → Finish)*.
2. **Download the project:** Click the green **`<> Code → Download ZIP`** button on GitHub (and extract it), **OR** run:
   ```powershell
   git clone https://github.com/Erhant-ant/Ant_Studyo.git
   ```
3. **Open a Terminal / PowerShell** inside `apps/ant-pdf-studio` and run:

#### Option A — Run Immediately in Any Browser (`http://localhost:5173`)
```powershell
cd Ant_Studyo\apps\ant-pdf-studio
npm install
npm run dev
```
Open **`http://localhost:5173`** in Microsoft Edge, Chrome, or Firefox. Drag and drop any `.pdf` or `.udf` file!

#### Option B — Install Permanently as a Browser Extension (Edge / Chrome — Works With 1 Click Forever!)
```powershell
cd Ant_Studyo\apps\ant-pdf-studio
npm install
npm run build
```
1. Open **`edge://extensions`** (in Microsoft Edge) or **`chrome://extensions`** (in Chrome).
2. Switch **Developer mode** to **ON**.
3. Click **Load unpacked** and select the **`dist`** folder inside `apps/ant-pdf-studio`.
4. Pin **Ant PDF Studio** to your toolbar — click it anytime with **no terminal and no internet needed**!

*(For Chrome/Firefox MV3 release ZIPs run `npm run package:all`; see [`EDGE_INSTALLATION.md`](EDGE_INSTALLATION.md) and [`MULTI_PLATFORM_PACKAGING.md`](MULTI_PLATFORM_PACKAGING.md).)*

---

## 📖 Quick Everyday Guides

### ✏️ 1. How to Edit Text, Tables & Images Directly Inside a PDF
1. Drag and drop your `.pdf` file onto the Ant PDF Studio window.
2. Click **`Edit PDF`** in the PDF viewer toolbar (or **`Edit → Edit PDF Content`**).
3. **Click any line of text or table cell** directly on the PDF page to type new text, change size/bold/color, drag the handle to move it, or click the trash icon to delete it.
4. Click **`+ Text`**, **`+ Table`**, **`+ Image`**, or **`PDF Find & Replace`** to insert new objects or replace words across every page.
5. Click **`Apply to PDF`** (updates live) or **`Apply & Download`** (saves a clean non-destructive `-duzenlenmis.pdf` copy without touching your original file!).

### ⚖️ 2. How to Open, Edit & Convert Turkish UYAP (`.udf`) Files
1. Drag and drop any `.udf` file (court petitions, decisions, contracts) into Ant PDF Studio — **no Java installation required!**
2. If the file carries an electronic signature (`sign.sgn`), Ant PDF Studio automatically alerts you that saving edits produces an unsigned copy (which must be re-signed via UYAP for official submission).
3. Edit paragraphs, headings, bold/italic/underline styles, alignments, and merged tables cleanly in the Word-like editor.
4. Export to **any format** under **`File`**:
   - **`Export as UYAP UDF (.udf)`** *(genuine `format_id="1.8"` compatible with UYAP Editor)*
   - **`Export as PDF (.pdf)`** *(embedded Turkish Unicode Noto Sans)*
   - **`Export as Word (.docx)`**, **`.odt`**, **`.rtf`**, **`.epub`**, **`.html`**, **`.md`**, or **`.txt`**.

### 🎓 3. Academic Research, Offline OCR & Pro PDF Tools
- **Bidirectional Quote Transfer:** Highlight PDF text → Smart Text Cleaner fixes broken lines & hyphenation → 1-click transfer to the Right Word Editor with APA 7 / MLA / Chicago / Harvard / IEEE / Vancouver citation → **click the citation badge anytime to jump back to the exact PDF page & highlighted coordinates!**
- **Offline TR + EN OCR (`Tools → Offline OCR`):** Convert scanned PDFs or photos into selectable **Searchable PDFs** or editable **DOCX** completely offline.
- **Page, Form & Security Tools:** Merge/Split/Rotate/Reorder, Odd/Even, 2-Up, Book Spreads, Blank/Duplicate detector, AcroForms (fill/create/flatten), Visual + ECDSA P-256 tamper-detection seal, Verified Physical Redaction + PII scanner (T.C. Kimlik, IBAN, cards), Batch Queue Manager, and Strictly Opt-In AI Assistant (disabled by default).

---

## ❓ Frequently Asked Questions (FAQ)

<details>
<summary><b>Does "Edit PDF" really change the PDF text, or does it just draw a white box on top?</b></summary>
<br/>
It <b>genuinely rewrites the real PDF <code>/Contents</code> stream</b> (<code>BT..ET</code>, <code>Tj</code>/<code>TJ</code>/<code>'</code>/<code>"</code>) — the old text is physically excised from the PDF stream and replaced with real searchable Unicode text (verified by automated PDF.js text-extraction tests!). If a page contains an opaque Form XObject or scanned raster image where stream excision isn't possible, Ant PDF Studio transparently reports it instead of hiding it.
</details>

<details>
<summary><b>Can I open UYAP <code>.udf</code> files on Windows, macOS, or Linux without installing Java?</b></summary>
<br/>
<b>Yes!</b> Ant PDF Studio parses and writes native UYAP <code>format_id="1.8"</code> ZIP/XML archives directly inside your browser using TypeScript — zero Java runtime needed.
</details>

<details>
<summary><b>Does Ant PDF Studio work with Turkish characters (<code>ğ, ü, ş, ı, İ, ö, ç</code>)?</b></summary>
<br/>
<b>100% native support.</b> Full Turkish <code>I/İ/ı/i</code> case-aware search, bundled unsubsetted Noto Sans Unicode PDF font embedding, offline Turkish Tesseract OCR model, and complete Turkish + English runtime UI switching.
</details>

<details>
<summary><b>Are my original PDF or UYAP files overwritten?</b></summary>
<br/>
<b>Never.</b> All operations are strictly non-destructive and always produce a verified new output file while preserving your original file untouched.
</details>

---

## 🛠️ Developer Verification Commands

```powershell
npm run typecheck   # Strict TypeScript check (0 errors)
npm test            # 68/68 Vitest unit, security, PDF stream & UYAP .udf tests
npm run build       # Production MV3 bundle into dist/
npm run test:e2e    # 23/23 live Microsoft Edge E2E checks (OCR, PDF Edit, UYAP, High-DPI, WCAG)
npm run package:all # Build verified Edge, Chrome & Firefox MV3 store ZIPs + SHA256SUMS
```

> **Centralized Brand Configuration:** The product name is managed in one file ([`src/config/brand.ts`](src/config/brand.ts)). Full documentation map: [`FEATURES.md`](FEATURES.md) • [`FORMAT_SUPPORT_MATRIX.md`](FORMAT_SUPPORT_MATRIX.md) • [`ARCHITECTURE.md`](ARCHITECTURE.md) • [`SECURITY.md`](SECURITY.md) • [`PRIVACY.md`](PRIVACY.md) • [`USER_GUIDE_EN.md`](USER_GUIDE_EN.md) • [`USER_GUIDE_TR.md`](USER_GUIDE_TR.md) • [`CHANGELOG.md`](CHANGELOG.md).
