/**
 * Browser smoke via Playwright request + navigation (Nest BFF through dbo-front).
 * Does not require Next pages when UI boot is blocked by managed-secrets in standalone prod build.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const mode = (process.env.E2E_MODE ?? "DEDICATED").toUpperCase();
const front =
  process.env.DBO_FRONT_URL ??
  (mode === "SHARED"
    ? `http://${process.env.E2E_SHARED_HOST ?? "dbo-e2e-shared.local"}:3211`
    : "http://127.0.0.1:3211");
const outDir = process.env.E2E_ARTIFACT_DIR ?? "/opt/cursor/artifacts";
mkdirSync(outDir, { recursive: true });

const identifier = "E2E1234";
const otp = "123456";
const slug = mode.toLowerCase();

async function run() {
  const orgNo = process.env.E2E_ORG_NO_A ?? "104321";
  const sharedHost = process.env.E2E_SHARED_HOST ?? "dbo-e2e-shared.local";
  const tenantHeaders = mode === "SHARED" ? { Host: sharedHost } : undefined;
  const authBody = { identifier, channel: "CORPORATE" };
  if (mode === "SHARED") authBody.orgNo = orgNo;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const health = await context.request.get(`${front}/api/health`, { headers: tenantHeaders });
  await page.setContent(`<pre>health:${health.status()}</pre>`);
  await page.screenshot({ path: `${outDir}/bank-dbo-${slug}-health.png`, fullPage: true });
  if (!health.ok()) throw new Error(`health ${health.status()}`);

  const otpReq = await context.request.post(`${front}/api/auth/otp/request`, {
    headers: tenantHeaders,
    data: authBody,
  });
  if (!otpReq.ok()) throw new Error(`otp request ${otpReq.status()} ${await otpReq.text()}`);

  const otpVer = await context.request.post(`${front}/api/auth/otp/verify`, {
    headers: tenantHeaders,
    data: { ...authBody, code: otp },
  });
  if (!otpVer.ok()) throw new Error(`otp verify ${otpVer.status()} ${await otpVer.text()}`);

  const accounts = await context.request.get(`${front}/api/accounts`, { headers: tenantHeaders });
  if (!accounts.ok()) throw new Error(`accounts ${accounts.status()} ${await accounts.text()}`);
  const accountsJson = await accounts.json();
  await page.setContent(
    `<pre>${JSON.stringify(accountsJson, null, 2)}</pre>`,
    { waitUntil: "commit" },
  );
  await page.screenshot({ path: `${outDir}/bank-dbo-${slug}-accounts.png`, fullPage: true });
  if (!accountsJson.items) throw new Error("accounts response missing items");

  await page.goto(`${front}/login`, { waitUntil: "domcontentloaded", timeout: 15_000 }).catch(() => null);
  await page.screenshot({ path: `${outDir}/bank-dbo-${slug}-login.png`, fullPage: true });

  await browser.close();
  console.log(`OK ${mode} ${front}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});