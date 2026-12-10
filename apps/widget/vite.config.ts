/**
 * Vite builds the widget into ONE JavaScript file: apps/web/public/widget.js.
 *
 * Why into the dashboard's public/ folder? Next.js serves everything in
 * public/ as-is, so the dashboard's domain hosts the widget for free:
 *   https://<dashboard>/widget.js
 * and the widget calls the API through that same domain (/api/widget/…).
 * No separate hosting, one URL for businesses to remember.
 *
 * "library mode" + format "iife" (Immediately Invoked Function Expression)
 * means the file runs by itself as soon as it loads. No import/bundler is
 * needed on the business's site, and React is bundled INSIDE the file
 * so it can't clash with whatever their site uses.
 *
 * Size: the code is written with React, but the BUILD swaps React for Preact
 * (the aliases below): same API (useState, useEffect, createRoot…) in ~4 KB
 * instead of ~60 KB. The widget loads on every page of every customer's
 * website, so every KB is paid many times.
 *
 *   npm run build -w @wakeel/widget   → build once (also runs before the dashboard's build)
 *   npm run dev -w @wakeel/widget     → rebuild on every save (part of `npm run dev`)
 *   test page: http://localhost:3000/widget-test.html?key=wk_…
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "react-dom/client": "preact/compat/client",
      "react-dom": "preact/compat",
      "react/jsx-runtime": "preact/jsx-runtime",
      react: "preact/compat",
    },
  },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: "../web/public",
    emptyOutDir: false, // public/ has other files: never wipe it
    copyPublicDir: false,
    lib: {
      entry: "src/main.tsx",
      name: "WakeelWidget",
      formats: ["iife"],
      fileName: () => "widget.js",
    },
  },
});
