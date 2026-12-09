import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const host = process.env.TAURI_DEV_HOST || "127.0.0.1";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    host,
    port: 1420,
    strictPort: true,
  },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: {
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          // Preserve explicit dynamic lazy-loaded DOCX codecs (docx, mammoth, jszip)
          if (
            id.includes("/docx/") ||
            id.includes("\\docx\\") ||
            id.includes("/mammoth/") ||
            id.includes("\\mammoth\\") ||
            id.includes("/jszip/") ||
            id.includes("\\jszip\\")
          ) {
            return undefined;
          }
          if (
            id.includes("/react/") ||
            id.includes("\\react\\") ||
            id.includes("/react-dom/") ||
            id.includes("\\react-dom\\") ||
            id.includes("/scheduler/") ||
            id.includes("\\scheduler\\") ||
            id.includes("/@radix-ui/") ||
            id.includes("\\@radix-ui\\") ||
            id.includes("/@floating-ui/") ||
            id.includes("\\@floating-ui\\") ||
            id.includes("/aria-hidden/") ||
            id.includes("\\aria-hidden\\") ||
            id.includes("/react-remove-scroll") ||
            id.includes("\\react-remove-scroll")
          ) {
            return "vendor-react-ui";
          }
          if (
            id.includes("/@tiptap/") ||
            id.includes("\\@tiptap\\") ||
            id.includes("/prosemirror-") ||
            id.includes("\\prosemirror-") ||
            id.includes("/orderedmap/") ||
            id.includes("\\orderedmap\\") ||
            id.includes("/rope-sequence/") ||
            id.includes("\\rope-sequence\\") ||
            id.includes("/w3c-keyname/") ||
            id.includes("\\w3c-keyname\\")
          ) {
            return "vendor-tiptap";
          }
          if (
            id.includes("/zod/") ||
            id.includes("\\zod\\") ||
            id.includes("/lucide-react/") ||
            id.includes("\\lucide-react\\") ||
            id.includes("/dompurify/") ||
            id.includes("\\dompurify\\")
          ) {
            return "vendor-utils";
          }
          return undefined;
        },
      },
    },
  },
});
