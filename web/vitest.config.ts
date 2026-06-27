import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";

// Separate from vite.config.ts to avoid a vite version-type clash between the
// app's vite 8 and the vite bundled by vitest. Vitest transforms TSX via
// esbuild, so the React plugin isn't needed here.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
});
