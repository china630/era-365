import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const repoRoot = process.cwd();

const fromTestEnv = process.env.UI_GEOMETRY_SIGNING_KEY ?? '';
const signingKey = fromTestEnv.length >= 16 ? fromTestEnv : randomBytes(24).toString('hex');
process.env.UI_GEOMETRY_SIGNING_KEY = signingKey;

const HOTEL_URL = process.env.PLAYWRIGHT_HOTEL_URL ?? 'http://127.0.0.1:3201';
const CLINIC_URL = process.env.PLAYWRIGHT_CLINIC_URL ?? 'http://127.0.0.1:3203';
const skipServers = Boolean(process.env.PLAYWRIGHT_SKIP_WEBSERVER);
const usePrebuiltServers = Boolean(process.env.CI && process.env.UI_GEOMETRY_PREBUILT === '1');

function satelliteDevOrStartCommand(port: number): string {
  return usePrebuiltServers
    ? `npx next start -H 127.0.0.1 -p ${port}`
    : `npx next dev -H 127.0.0.1 -p ${port}`;
}

const serverEnv = {
  ...process.env,
  AUTH_JWT_SECRET: signingKey,
  NODE_ENV: 'development',
  NEXT_TELEMETRY_DISABLED: '1',
};

export default defineConfig({
  testDir: './specs',
  timeout: 90_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.GITHUB_ACTIONS ? 1 : 0,
  workers: 1,
  outputDir: 'test-results',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000,
    locale: 'en-US',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: 'geometry-self',
      testMatch: /self\.spec\.ts/,
    },
    {
      name: 'hotel',
      testMatch: /hotel\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: HOTEL_URL },
    },
    {
      name: 'clinic',
      testMatch: /clinic\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: CLINIC_URL },
    },
  ],
  webServer: skipServers
    ? undefined
    : [
        {
          command: satelliteDevOrStartCommand(3201),
          cwd: path.join(repoRoot, 'era-hotel-pms'),
          url: `${HOTEL_URL}/login`,
          reuseExistingServer: !process.env.CI,
          timeout: usePrebuiltServers ? 120_000 : process.env.CI ? 300_000 : 180_000,
          env: serverEnv,
        },
        {
          command: satelliteDevOrStartCommand(3203),
          cwd: path.join(repoRoot, 'era-clinic'),
          url: `${CLINIC_URL}/login`,
          reuseExistingServer: !process.env.CI,
          timeout: usePrebuiltServers ? 120_000 : process.env.CI ? 300_000 : 180_000,
          env: serverEnv,
        },
      ],
});
