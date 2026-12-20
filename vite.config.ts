import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function normalizeBasePath(raw: string | undefined): string {
  if (!raw || raw.trim() === "") return "/";
  const trimmed = raw.trim();
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
}

function vendorChunkName(id: string): string | undefined {
  const normalized = id.replace(/\\/g, "/");
  if (!normalized.includes("/node_modules/")) return undefined;
  if (normalized.includes("/node_modules/elkjs/")) return "elk-vendor";
  if (
    normalized.includes("/node_modules/@xyflow/") ||
    normalized.includes("/node_modules/d3-") ||
    normalized.includes("/node_modules/zustand/")
  ) {
    return "xyflow-vendor";
  }
  if (
    normalized.includes("/node_modules/convex/") ||
    normalized.includes("/node_modules/@convex-dev/")
  ) {
    return "convex-vendor";
  }
  if (
    normalized.includes("/node_modules/react/") ||
    normalized.includes("/node_modules/react-dom/") ||
    normalized.includes("/node_modules/scheduler/")
  ) {
    return "react-vendor";
  }
  return undefined;
}

export default defineConfig({
  base: normalizeBasePath(process.env.VITE_BASE_PATH),
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: vendorChunkName,
      },
    },
  },
});
