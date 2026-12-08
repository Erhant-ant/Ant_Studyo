import { BRAND } from '../config/brand';

const MENU_OPEN_STUDIO = `${BRAND.id}-open-studio`;
const MENU_OPEN_LINK = `${BRAND.id}-open-link`;

/**
 * MV3 Service Worker — Strictly stateless across idle terminations.
 * All event listeners are registered synchronously at top level.
 */

chrome.runtime.onInstalled.addListener(async () => {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: MENU_OPEN_LINK,
      title: `Open link in ${BRAND.name}`,
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: MENU_OPEN_STUDIO,
      title: `Open ${BRAND.name}`,
      contexts: ['action', 'page'],
    });
  } catch (err) {
    console.error('[AntPDF SW] Context menu registration failed:', err);
  }
});

chrome.action.onClicked.addListener(async () => {
  await openStudioTab();
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId === MENU_OPEN_LINK && typeof info.linkUrl === 'string') {
    const safeUrl = validateRemoteUrl(info.linkUrl);
    if (!safeUrl) {
      await flashBadge('ERR', '#dc2626');
      return;
    }
    await chrome.storage.local.set({
      [`${BRAND.storagePrefix}:pendingRemoteUrl`]: {
        url: safeUrl,
        requestedAt: Date.now(),
      },
    });
    await flashBadge('OK', '#16a34a');
    await openStudioTab(`?pendingUrl=${encodeURIComponent(safeUrl)}`);
    return;
  }

  if (info.menuItemId === MENU_OPEN_STUDIO) {
    await openStudioTab();
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Strictly accept IPC messages only from this extension's own pages
  if (!sender || sender.id !== chrome.runtime.id) return false;
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'REQUEST_ORIGIN_PERMISSION' && typeof message.origin === 'string') {
    const validSingleOrigin = isValidSingleOriginPattern(message.origin);
    if (!validSingleOrigin) {
      sendResponse({ granted: false, error: 'Rejected unsafe or overly broad origin pattern.' });
      return false;
    }
    // Call chrome.permissions.request synchronously as first operation to preserve user gesture
    const requestPromise = chrome.permissions.request({ origins: [message.origin] });
    (async () => {
      try {
        const granted = await requestPromise;
        sendResponse({ granted });
      } catch (error: unknown) {
        sendResponse({
          granted: false,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    })();
    return true;
  }

  if (message.type === 'CONSUME_PENDING_URL') {
    (async () => {
      const key = `${BRAND.storagePrefix}:pendingRemoteUrl`;
      const result = await chrome.storage.local.get(key);
      await chrome.storage.local.remove(key);
      try {
        await chrome.action.setBadgeText({ text: '' });
      } catch {
        // Ignore if action badge is unavailable
      }
      sendResponse({ pending: result[key] ?? null });
    })();
    return true;
  }

  return false;
});

function isValidSingleOriginPattern(pattern: string): boolean {
  if (!/^https?:\/\/[^/*?\s#]+\/\*$/.test(pattern)) return false;
  try {
    const base = pattern.slice(0, -1); // strip trailing '*'
    const parsed = new URL(base);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname.length > 0 && !parsed.hostname.includes('*');
  } catch {
    return false;
  }
}

function validateRemoteUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

async function openStudioTab(query = ''): Promise<void> {
  const studioUrl = chrome.runtime.getURL(`index.html${query}`);
  await chrome.tabs.create({ url: studioUrl });
}

async function flashBadge(text: string, color: string): Promise<void> {
  try {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
  } catch {
    // Badge API optional on some hosts
  }
}
