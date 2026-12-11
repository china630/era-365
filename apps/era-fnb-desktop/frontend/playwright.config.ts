import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/mocked",
  outputDir: "./e2e/report-mocked/test-results",
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "./e2e/report-mocked/html" }]],
  use: { baseURL: "http://127.0.0.1:4173", viewport: { width: 1280, height: 800 } },
  webServer: {
    command: "npx vite --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
    env: { VITE_MOCK: "1" },
  },
});
