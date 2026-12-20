import { defineConfig } from "vite";

// `base: "./"` keeps every generated URL relative, so the built site works at
// the root of a domain, inside a GitHub Pages subdirectory, or from a local
// static preview without changing a single path.
export default defineConfig({
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
  build: {
    target: "es2020",
    assetsInlineLimit: 0,
  },
});
