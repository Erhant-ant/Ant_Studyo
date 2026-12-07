import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'esnext',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        background: resolve(import.meta.dirname, 'src/extension/background.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) =>
          chunkInfo.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)/, priority: 30 },
            { name: 'vendor-pdfjs', test: /node_modules[\\/]pdfjs-dist/, priority: 25 },
            { name: 'vendor-pdflib', test: /node_modules[\\/](pdf-lib|@pdf-lib|fontkit|@foliojs-fork|pako)/, priority: 25 },
            { name: 'vendor-tiptap', test: /node_modules[\\/](@tiptap|prosemirror)/, priority: 25 },
            { name: 'vendor-office', test: /node_modules[\\/](docx|mammoth|jszip|xmlbuilder2|dompurify)/, priority: 20 },
            { name: 'vendor-ocr', test: /node_modules[\\/]tesseract\.js/, priority: 20 },
          ],
        },
      },
    },
  },
  worker: {
    format: 'es',
  },
});
