/**
 * Vite builds the widget into ONE JavaScript file: dist/wakeel-widget.js.
 *
 * A business adds the chat to its website with a single tag:
 *   <script src="https://.../wakeel-widget.js" data-api="https://wakeel-api..." defer></script>
 *
 * "library mode" + format "iife" (Immediately Invoked Function Expression)
 * means the file runs by itself as soon as it loads. No import/bundler is
 * needed on the business's site, and React is bundled INSIDE the file
 * so it can't clash with whatever their site uses.
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  // Fixed port (strictPort = fail instead of silently picking another),
  // so it never collides with other local projects on Vite's default 5173.
  server: { port: 5180, strictPort: true },
  build: {
    lib: {
      entry: "src/main.tsx",
      name: "WakeelWidget",
      formats: ["iife"],
      fileName: () => "wakeel-widget.js",
    },
  },
});
