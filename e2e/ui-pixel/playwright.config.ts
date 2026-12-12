import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

function findRepoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 4; i += 1) {
    if (existsSync(path.join(dir, 'e2e', 'ui-pixel', 'playwright.config.ts'))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error('e2e/ui-pixel/playwright.config.ts was not found from the working directory');
}

const repoRoot = findRepoRoot();
const suiteDir = path.join(repoRoot, 'e2e', 'ui-pixel');

const fromTestEnv = process.env.UI_PIXEL_SIGNING_KEY ?? '';
const signingKey = fromTestEnv.length >= 16 ? fromTestEnv : randomBytes(24).toString('hex');
process.env.UI_PIXEL_SIGNING_KEY = signingKey;
// Shared signer in e2e/ui-geometry/session.ts reads this name. The value is generated here.
process.env.UI_GEOMETRY_SIGNING_KEY = signingKey;

const HOTEL_URL = process.env.PLAYWRIGHT_HOTEL_URL ?? 'http://127.0.0.1:3211';
const CLINIC_URL = process.env.PLAYWRIGHT_CLINIC_URL ?? 'http://127.0.0.1:3213';
const skipServers = Boolean(process.env.PLAYWRIGHT_SKIP_WEBSERVER);
const suite = process.env.UI_PIXEL_SUITE ?? 'all';

const serverEnv = {
  ...process.env,
  AUTH_JWT_SECRET: signingKey,
  NODE_ENV: 'development',
  NEXT_TELEMETRY_DISABLED: '1',
};

const chromiumArgs = [
  '--font-render-hinting=none',
  '--disable-skia-runtime-opts',
  '--disable-font-subpixel-positioning',
  '--disable-lcd-text',
  '--force-device-scale-factor=1',
  '--force-color-profile=srgb',
  '--hide-scrollbars',
];

const hotelServer = {
  command: 'npx next dev -H 127.0.0.1 -p 3211',
  cwd: path.join(repoRoot, 'era-hotel-pms'),
  url: `${HOTEL_URL}/login`,
  reuseExistingServer: !process.env.CI,
  timeout: 240_000,
  env: serverEnv,
};

const clinicServer = {
  command: 'npx next dev -H 127.0.0.1 -p 3213',
  cwd: path.join(repoRoot, 'era-clinic'),
  url: `${CLINIC_URL}/login`,
  reuseExistingServer: !process.env.CI,
  timeout: 240_000,
  env: serverEnv,
};

const webServers = [];
if (suite !== 'clinic') webServers.push(hotelServer);
if (suite !== 'hotel') webServers.push(clinicServer);

export default defineConfig({
  testDir: './specs',
  timeout: 180_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  updateSnapshots: 'none',
  outputDir: path.join(suiteDir, 'test-results'),
  snapshotPathTemplate: '{testDir}/../snapshots/{projectName}/{platform}/{arg}{ext}',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: path.join(suiteDir, 'playwright-report') }],
  ],
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
      maxDiffPixelRatio: 0.01,
      threshold: 0.2,
    },
  },
  use: {
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
    actionTimeout: 20_000,
    locale: 'en-US',
    timezoneId: 'Asia/Baku',
    colorScheme: 'light',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    contextOptions: { reducedMotion: 'reduce' },
    launchOptions: { args: chromiumArgs },
  },
  projects: [
    {
      name: 'hotel',
      testMatch: /hotel\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: HOTEL_URL, viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'clinic',
      testMatch: /clinic\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: CLINIC_URL, viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: skipServers ? undefined : webServers,
});
