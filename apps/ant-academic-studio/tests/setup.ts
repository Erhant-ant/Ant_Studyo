import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Node 26+ exposes a stub global `localStorage` without `--localstorage-file`,
// which can shadow jsdom's Storage implementation during unit/integration tests.
if (
  typeof window !== "undefined" &&
  (typeof window.localStorage === "undefined" || typeof window.localStorage.getItem !== "function")
) {
  const store = new Map<string, string>();
  const memoryStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(window, "localStorage", {
    value: memoryStorage,
    configurable: true,
  });
}

// jsdom does not implement Range/Text/Element getClientRects used by ProseMirror scrollIntoView
if (typeof Range !== "undefined" && typeof Range.prototype.getClientRects !== "function") {
  Range.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: function* () {},
    }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      toJSON: () => ({}),
    }) as DOMRect;
}

if (
  typeof HTMLElement !== "undefined" &&
  typeof HTMLElement.prototype.getClientRects !== "function"
) {
  HTMLElement.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: function* () {},
    }) as unknown as DOMRectList;
}

if (
  typeof Text !== "undefined" &&
  typeof (Text.prototype as unknown as { getClientRects?: unknown }).getClientRects !== "function"
) {
  Object.defineProperty(Text.prototype, "getClientRects", {
    value: () => ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: function* () {},
    }),
    configurable: true,
  });
}

afterEach(() => {
  cleanup();
});
