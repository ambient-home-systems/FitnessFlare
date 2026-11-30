import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the Worker runs under `wrangler dev` on port 8787 and Vite
// proxies the API to it, so the app and the API share one origin.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      input: {
        app: fileURLToPath(new URL("index.html", import.meta.url)),
        // The sign-in spike's test page (T0.6), served at /spike/sign-in.html.
        // T0.12 removes it with the page.
        spike: fileURLToPath(new URL("spike/sign-in.html", import.meta.url)),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": "http://localhost:8787",
    },
  },
});
