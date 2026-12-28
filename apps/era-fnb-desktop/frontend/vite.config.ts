import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import wails from "@wailsio/runtime/plugins/vite";

const mock = process.env.VITE_MOCK === "1";
const rootDir = path.dirname(fileURLToPath(import.meta.url));

const sharedAlias = {
  "@era/desktop-shell": path.resolve(rootDir, "../../../packages/era-desktop-shell/react/src"),
  react: path.resolve(rootDir, "node_modules/react"),
  "react-dom": path.resolve(rootDir, "node_modules/react-dom"),
  "lucide-react": path.resolve(rootDir, "node_modules/lucide-react"),
};

export default defineConfig({
  plugins: mock ? [react()] : [react(), wails(path.resolve(rootDir, "bindings"))],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: mock
      ? {
          ...sharedAlias,
          "@wailsio/runtime": path.resolve(rootDir, "src/mocks/wails-runtime.ts"),
        }
      : sharedAlias,
  },
  server: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
    fs: { allow: [path.resolve(rootDir, "../../..")] },
  },
});