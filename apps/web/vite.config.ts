import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// In development the Worker runs under `wrangler dev` on port 8787 and Vite
// proxies the API to it, so the app and the API share one origin.
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // The service worker (T1.21) is hand-written in src/sw.ts; the plugin
    // builds it to /sw.js and gives it the list of the app's own files. The
    // manifest stays in public/, and the app registers the worker itself.
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      injectRegister: false,
      manifest: false,
      devOptions: { enabled: false },
      injectManifest: {
        rollupFormat: "iife",
        // The barcode reader's WebAssembly (about 0.9 MB) is fetched only
        // when Scan opens, and a lookup needs a connection anyway.
        globPatterns: ["**/*.{js,css,html,svg,png,webmanifest}"],
        globIgnores: ["**/*.wasm", "sw.js"],
      },
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": "http://localhost:8787",
    },
  },
});
