/**
 * Browser proof: satellite middleware allows page when refresh cookie exists + access invalid.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawnSync } from "node:child_process";

const webUrl = process.env.RETAIL_WEB_URL?.trim() || "http://127.0.0.1:23204";

test("Retail: invalid access + refresh cookie does not redirect to /login", async (t) => {
  const probe = spawnSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", webUrl], {
    encoding: "utf8",
  });
  if (!/^([23]|401)/.test(probe.stdout ?? "")) {
    t.skip(`Retail web not reachable at ${webUrl} (curl ${probe.stdout})`);
    return;
  }

  const browser = await chromium.launch({ headless: true });
  try {
  const context = await browser.newContext();
  await context.addCookies([
    {
      name: "era_retail_session",
      value: "invalid.access.token",
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
    },
    {
      name: "era_retail_refresh",
      value: "mock-refresh-transport",
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
    },
  ]);
  const page = await context.newPage();
  let loginRedirect = false;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame() && frame.url().includes("/login")) {
      loginRedirect = true;
    }
  });

  await page.goto(`${webUrl}/settings`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(1500);

  assert.equal(loginRedirect, false, `url=${page.url()}`);
  await page.screenshot({
    path: "/opt/cursor/artifacts/retail-expired-access-refresh-cookie-no-login.png",
    fullPage: true,
  });
  } finally {
    await browser.close();
  }
});