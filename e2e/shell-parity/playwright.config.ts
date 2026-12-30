import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./specs",
  // One spec walks every locale/viewport/route; clinic cold dev compile can exceed 10m on CI.
  timeout: 900_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    ...devices["Desktop Chrome"],
    trace: "off",
    locale: "az-AZ",
    timezoneId: "Asia/Baku",
  },
});
