# ADR-004: Local Storage, Auto-Save, Version History & Crash Recovery

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

Users spend hours writing research notes, literature syntheses, and manuscripts in Ant PDF Studio. Browser extension storage can be evicted by OS disk pressure, browser profile resets, or extension uninstallation. Section 24 mandates zero preventable data loss.

## Decision

1. **Primary Persistence (`IndexedDB` via `idb`, ISC license):**
   - Object stores: `workspaces`, `workingDocuments`, `documentSnapshots` (version history), `deletedTrash` (soft-delete recovery bin), `sourceBlobs` (cached local PDF copies / handles when permitted), `annotations`, `citations`, `vocabularyCards`, `settings`.
   - Why IndexedDB over `chrome.storage.local`? `chrome.storage.local` defaults to a 10MB quota and serializes JSON synchronously across IPC; IndexedDB handles hundreds of megabytes of binary blobs and structured research records asynchronously. `chrome.storage.local` is reserved solely for small extension preferences and service-worker handoff pointers.
2. **Crash Recovery & Auto-Save Pipeline:**
   - Debounced auto-save (800ms after edit) + immediate write on critical actions (quote transfer, page break, tab switch).
   - Automatic version snapshot every 5 minutes of active editing or manually via "Save Snapshot" (`Ctrl+S`), keeping the latest 30 snapshots per document with one-click restore & diff preview.
   - `beforeunload` warning whenever dirty unsaved changes exist.
   - Soft-delete Trash bin allowing recovery of accidentally deleted drafts or workspaces.
3. **Storage-Clear Protection — Portable Workspace Backup (`.antstudio.zip`):**
   - Users can export any workspace (or all workspaces) as a self-contained `.antstudio.zip` archive at any time, explicitly choosing whether to include source PDF binaries or store lightweight file metadata + SHA-256 hashes for re-linking.
   - Importing a backup validates archive safety (Zip Bomb guard + schema validation) before restoring.
4. **Atomic File Save Policy:**
   - When writing back via File System Access API (`createWritable()`), writes stream to a temporary swap file and commit atomically on `close()`, never truncating the original file if serialization fails.

## Consequences

- Research prose and citations survive tab crashes, browser restarts, and accidental deletions.
- Users retain full offline portability independent of browser extension lifecycle.
