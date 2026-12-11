import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@untitledui/icons": fileURLToPath(new URL("./src/icons/untitledui.ts", import.meta.url)),
      "react-aria-components": fileURLToPath(
        new URL("./src/types/react-aria-components.ts", import.meta.url),
      ),
    },
  },
  server: {
    host: "0.0.0.0",
    // React talks to NestJS only. NestJS forwards comparisons to FastAPI.
    proxy: {
      "/api": {
        target: process.env.VITE_API_PROXY_TARGET ?? "http://127.0.0.1:3000",
        changeOrigin: true,
      },
    },
  },
});
