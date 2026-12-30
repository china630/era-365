/**
 * Browser proof: expired/401 API + refresh 503 does not redirect to /login (Finance).
 * Run with finance web already on FINANCE_WEB_URL (default http://127.0.0.1:3000).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawnSync } from "node:child_process";

const webUrl = process.env.FINANCE_WEB_URL?.trim() || "http://127.0.0.1:3000";

test("Finance: 503 refresh keeps user on app shell (no /login redirect)", async (t) => {
  const probe = spawnSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", webUrl], {
    encoding: "utf8",
  });
  if (!/^[23]/.test(probe.stdout ?? "")) {
    t.skip(`Finance web not reachable at ${webUrl} (curl ${probe.stdout})`);
    return;
  }

  const browser = await chromium.launch({ headless: true });
  try {
  const context = await browser.newContext();
  await context.addCookies([
    {
      name: "era_finance_session",
      value: "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjF9.bad.sig",
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
    },
    {
      name: "era_finance_refresh",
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

  await page.addInitScript(() => {
    const user = {
      id: "browser-u1",
      email: "browser@era.test",
      role: "OWNER",
      organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      firstName: "Browser",
      lastName: "User",
      fullName: "Browser User",
      avatarUrl: null,
    };
    sessionStorage.setItem("erafinance_user", JSON.stringify(user));
    sessionStorage.setItem("erafinance_orgs", "[]");
  });

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Session revocation store unavailable" }),
    });
  });
  await page.route("**/api/auth/refresh", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Session revocation store unavailable" }),
    });
  });
  await page.route("**/api/auth/me", async (route) => {
    await route.fulfill({ status: 401, body: "Unauthorized" });
  });
  await page.route("**/api/system/currencies", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{ code: "AZN" }]),
    });
  });

  await page.goto(`${webUrl}/home`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(2_000);

  const path = new URL(page.url()).pathname;
  assert.equal(loginRedirect, false, `unexpected navigation to /login; url=${page.url()}`);
  assert.notEqual(path, "/login");

  await page.screenshot({
    path: "/opt/cursor/artifacts/finance-session-503-stays-on-page.png",
    fullPage: true,
  });
  } finally {
    await browser.close();
  }
});

test("Finance: invalid access without refresh cookie redirects to /login", async (t) => {
  const probe = spawnSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", webUrl], {
    encoding: "utf8",
  });
  if (!/^[23]/.test(probe.stdout ?? "")) {
    t.skip(`Finance web not reachable at ${webUrl}`);
    return;
  }
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    await context.addCookies([
      {
        name: "era_finance_session",
        value: "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjF9.bad.sig",
        domain: "127.0.0.1",
        path: "/",
        httpOnly: true,
      },
    ]);
    const page = await context.newPage();
    await page.goto(`${webUrl}/home`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForURL(/\/login/, { timeout: 15_000 });
    assert.match(page.url(), /\/login/);
    await page.screenshot({
      path: "/opt/cursor/artifacts/finance-genuine-401-login.png",
      fullPage: true,
    });
  } finally {
    await browser.close();
  }
});