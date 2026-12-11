import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@era/desktop-shell": path.resolve(__dirname, "../../../packages/era-desktop-shell/react/src"),
      react: path.resolve(__dirname, "node_modules/react"),
      "react-dom": path.resolve(__dirname, "node_modules/react-dom"),
      "lucide-react": path.resolve(__dirname, "node_modules/lucide-react"),
    },
  },
  server: {
    fs: { allow: [path.resolve(__dirname, "../../..")] },
  },
  test: {
    environment: "jsdom",
    maxWorkers: 2,
    include: ["src/**/*.spec.ts", "src/**/*.spec.tsx", "../../../packages/era-desktop-shell/react/src/**/*.spec.ts", "../../../packages/era-desktop-shell/react/src/**/*.spec.tsx"],
  },
});
