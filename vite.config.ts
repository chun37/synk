import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  root: "web-client",
  resolve: {
    alias: {
      "@": resolve(__dirname, "."),
    },
  },
  build: {
    outDir: resolve(__dirname, "dist/web-client"),
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
});
