import notoRegularUrl from '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url';
import notoBoldUrl from '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf?url';

let cachedRegular: Uint8Array | null = null;
let cachedBold: Uint8Array | null = null;

async function loadFontBytes(assetUrl: string, nodeRelPath: string): Promise<Uint8Array> {
  // Node / Vitest fallback where fetch() on file-relative Vite URLs does not read disk
  if (
    typeof process !== 'undefined' &&
    process.versions?.node &&
    !assetUrl.startsWith('http') &&
    !assetUrl.startsWith('chrome-extension:')
  ) {
    const fsSpec = 'node:' + 'fs/promises';
    const pathSpec = 'node:' + 'path';
    const { readFile } = (await import(/* @vite-ignore */ fsSpec)) as typeof import('node:fs/promises');
    const { resolve } = (await import(/* @vite-ignore */ pathSpec)) as typeof import('node:path');
    const buf = await readFile(resolve(process.cwd(), nodeRelPath));
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  const response = await fetch(assetUrl);
  if (!response.ok) {
    throw new Error(`Failed to load bundled Unicode font asset: ${assetUrl} (${response.status})`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Loads locally bundled full unsubsetted SIL OFL-1.1 / MIT Noto Sans TTF fonts
 * (complete ASCII + Turkish ğüşiöçĞÜŞİÖÇ + full Latin Extended). Zero external CDN requests.
 */
export async function getBundledUnicodeFonts(): Promise<{ regular: Uint8Array; bold: Uint8Array }> {
  if (!cachedRegular) {
    cachedRegular = await loadFontBytes(
      notoRegularUrl,
      'node_modules/@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf',
    );
  }
  if (!cachedBold) {
    cachedBold = await loadFontBytes(
      notoBoldUrl,
      'node_modules/@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf',
    );
  }
  return { regular: cachedRegular, bold: cachedBold };
}
