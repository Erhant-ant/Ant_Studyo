import { BRAND } from '../config/brand';
import { sanitizeFilename } from '../core/security/pathGuard';

export type PlatformRuntime = 'edge-mv3' | 'web' | 'tauri';

export interface PendingRemoteUrl {
  url: string;
  requestedAt: number;
}

export interface SaveFileOptions {
  suggestedName: string;
  mimeType: string;
  description?: string;
  extension?: string;
}

export interface PlatformAdapter {
  readonly runtime: PlatformRuntime;
  getSetting<T>(key: string, fallback: T): Promise<T>;
  setSetting<T>(key: string, value: T): Promise<void>;
  saveBlob(blob: Blob, options: SaveFileOptions): Promise<'fs-access' | 'download'>;
  requestOriginPermission(originPattern: string): Promise<boolean>;
  consumePendingRemoteUrl(): Promise<PendingRemoteUrl | null>;
}

function isChromeExtensionRuntime(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.runtime !== 'undefined' &&
    typeof chrome.runtime.id === 'string' &&
    chrome.runtime.id.length > 0
  );
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function detectRuntime(): PlatformRuntime {
  if (isTauriRuntime()) return 'tauri';
  if (isChromeExtensionRuntime()) return 'edge-mv3';
  return 'web';
}

interface SaveFilePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

class DefaultPlatformAdapter implements PlatformAdapter {
  readonly runtime: PlatformRuntime;

  constructor() {
    this.runtime = detectRuntime();
  }

  async getSetting<T>(key: string, fallback: T): Promise<T> {
    const fullKey = `${BRAND.storagePrefix}:${key}`;
    if (this.runtime === 'edge-mv3' && typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const res = await chrome.storage.local.get(fullKey);
        return res[fullKey] !== undefined ? (res[fullKey] as T) : fallback;
      } catch {
        return fallback;
      }
    }
    try {
      const raw = window.localStorage.getItem(fullKey);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  async setSetting<T>(key: string, value: T): Promise<void> {
    const fullKey = `${BRAND.storagePrefix}:${key}`;
    if (this.runtime === 'edge-mv3' && typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        await chrome.storage.local.set({ [fullKey]: value });
        return;
      } catch {
        // Fall through to localStorage
      }
    }
    try {
      window.localStorage.setItem(fullKey, JSON.stringify(value));
    } catch {
      // Ignore quota errors on preference writes
    }
  }

  /**
   * Saves a Blob atomically via File System Access API (`createWritable`) when available,
   * falling back to standard anchor download. Never mutates an input file in place.
   */
  async saveBlob(blob: Blob, options: SaveFileOptions): Promise<'fs-access' | 'download'> {
    const safeName = sanitizeFilename(options.suggestedName, 'export');
    const win = window as SaveFilePickerWindow;

    if (typeof win.showSaveFilePicker === 'function') {
      try {
        const ext = options.extension?.startsWith('.')
          ? options.extension
          : options.extension
            ? `.${options.extension}`
            : undefined;
        const handle = await win.showSaveFilePicker({
          suggestedName: safeName,
          types: ext
            ? [
                {
                  description: options.description ?? safeName,
                  accept: { [options.mimeType]: [ext] },
                },
              ]
            : undefined,
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return 'fs-access';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        // Fallback to download if picker fails in sandboxed/iframe context
      }
    }

    const url = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = safeName;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      return 'download';
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  }

  async requestOriginPermission(originPattern: string): Promise<boolean> {
    if (this.runtime !== 'edge-mv3' || typeof chrome === 'undefined' || !chrome.permissions) {
      return true;
    }
    try {
      const already = await chrome.permissions.contains({ origins: [originPattern] });
      if (already) return true;
      return await chrome.permissions.request({ origins: [originPattern] });
    } catch {
      return false;
    }
  }

  async consumePendingRemoteUrl(): Promise<PendingRemoteUrl | null> {
    // Check URL query param first (works in both Edge extension and web)
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const pendingUrl = params.get('pendingUrl');
      if (pendingUrl) {
        // Strip query param cleanly so reloads do not re-prompt
        const cleanUrl = `${window.location.pathname}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
        if (this.runtime === 'edge-mv3' && chrome.runtime?.sendMessage) {
          try {
            await chrome.runtime.sendMessage({ type: 'CONSUME_PENDING_URL' });
          } catch {
            // Non-fatal
          }
        }
        return { url: pendingUrl, requestedAt: Date.now() };
      }
    }

    if (this.runtime === 'edge-mv3' && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        const res = (await chrome.runtime.sendMessage({ type: 'CONSUME_PENDING_URL' })) as {
          pending?: PendingRemoteUrl | null;
        };
        return res?.pending ?? null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export const platformAdapter: PlatformAdapter = new DefaultPlatformAdapter();
