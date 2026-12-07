# Privacy Policy & Data Handling — Ant PDF Studio

> **Effective Date:** 2026-12-07  
> **Core Promise:** Your documents stay on your device. Ant PDF Studio has no backend servers, collects zero telemetry, requires zero accounts, and never transmits document content without your explicit action.

---

## 1. Data Collection Summary

| Data Category | Collected by Developer? | Transmitted Off-Device? | Stored Locally? |
|---|---|---|---|
| Document contents (PDF, DOCX, notes) | **No** | **No** | Yes (IndexedDB on your device only) |
| File names & local paths | **No** | **No** | Yes (Workspace metadata in IndexedDB only) |
| Citations, annotations, highlights, vocabulary | **No** | **No** | Yes (IndexedDB on your device only) |
| Usage analytics / telemetry / crash dumps | **No** | **No** | No |
| User accounts / emails / payment info | **No** | **No** | No |
| Browsing history | **No** | **No** | No |

## 2. How Local Storage Works

All workspaces, drafts, version snapshots, annotations, citation libraries, and vocabulary flashcards are stored exclusively in your browser's local **IndexedDB** and extension `chrome.storage.local` (for lightweight UI settings such as language and theme).

- You can inspect, export (`.antstudio.zip`), or permanently erase all locally stored data at any time from **Settings → Storage & Backup**.
- Because browser storage can be cleared if you uninstall the extension or clear browser site data, Ant PDF Studio provides one-click local `.antstudio.zip` workspace backups.

## 3. Network Access

- **Default Mode (Offline):** Ant PDF Studio makes **zero** outbound network requests during normal operation. All fonts, scripts, icons, and PDF worker files are bundled locally inside the extension package.
- **User-Initiated Remote PDF Link (Optional):** If you right-click a web PDF link and choose *"Open in Ant PDF Studio"*, Ant PDF Studio displays the exact URL and asks for your confirmation before fetching the PDF directly from that origin to your browser memory.
- **Future Optional Integrations (Phases 6–7):** Optional academic metadata lookup (Crossref/OpenAlex) or user-configured AI providers will remain disabled by default, require explicit user configuration, clearly warn before sending any excerpt externally, and never store API keys in plaintext.

## 4. Permissions Transparency (Microsoft Edge / Chrome MV3)

- `storage`: Persists your chosen UI language (`tr-TR`/`en-US`), theme, and editor layout preferences locally.
- `contextMenus`: Adds the *"Open link in Ant PDF Studio"* right-click menu item on web links.
- `optional_host_permissions`: Never granted at install time; requested only for a specific origin if you explicitly ask Ant PDF Studio to download a remote web PDF link.
