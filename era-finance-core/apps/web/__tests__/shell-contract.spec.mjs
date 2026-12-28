import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.join(import.meta.dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

test("body uses desktop root rem scale and the page title line-height is 28px", () => {
  const layout = read("app/layout.tsx");
  const css = read("app/globals.css");
  assert.match(layout, /text-base/);
  assert.doesNotMatch(layout, /fontFamily:\s*"system-ui"/);
  assert.match(css, /@era\/satellite-kit\/ui\/era-desktop-root-scale\.css/);
  assert.match(css, /font-family:\s*"Segoe UI", system-ui, sans-serif/);
  assert.match(css, /font-size:\s*1rem/);
  assert.match(css, /body h1\s*\{[^}]*line-height:\s*1\.75rem\s*!important/s);
  assert.match(css, /align-self:\s*flex-start/);
});

test("status then plan sit left of language, and the bell name is Bildirişlər", () => {
  const header = read("components/layout/Header.tsx");
  const bell = read("components/notifications/in-app-notification-bell.tsx");
  assert.match(header, /data-era-slot="status"/);
  assert.match(header, /data-era-slot="plan"/);
  const cluster = header.slice(header.indexOf("tierBar={"));
  assert.ok(cluster.indexOf("<FinanceHeaderStatus") < cluster.indexOf('data-era-slot="plan"'));
  assert.ok(cluster.indexOf('data-era-slot="plan"') < cluster.indexOf("locale={"));
  assert.match(bell, /aria-label="Bildirişlər"/);
  assert.match(bell, /t\("nav\.notificationsTitle"\)/);
  for (const locale of ["az", "ru", "en"]) {
    const messages = fs.readFileSync(
      path.join(root, "../../packages/i18n/src/generated", `${locale}-translation.ts`),
      "utf8",
    );
    assert.match(messages, /"statusClock":/);
    assert.match(messages, /"notificationsBellAria": "Bildirişlər"/);
    assert.match(messages, /"notificationsTitle":/);
  }
});

test("super-admin data hub uses the common shell", () => {
  const shell = read("app/app-shell.tsx");
  assert.doesNotMatch(shell, /if \(superAdminRoute\)/);
  assert.match(shell, /EraAppShellLayout/);
  const gate = read("components/admin/data-gate.tsx");
  assert.match(gate, /isSuperAdmin/);
});

test("sidebar links carry the contract weight and text-base on the anchor", () => {
  const sidebar = read("components/layout/Sidebar.tsx");
  const item = sidebar.slice(sidebar.indexOf("function SideNavItem"));
  assert.match(item, /props\.isActive \? "font-semibold" : "font-medium"/);
  assert.match(item, /py-2 text-base transition/);
});

test("PWA assets skip the login redirect and the buyer worker leaves /api/ alone", () => {
  const middleware = read("middleware.ts");
  assert.match(middleware, /\/sw\.js/);
  assert.match(middleware, /\/manifest\.webmanifest/);
  assert.match(middleware, /\/icons\//);
  const sw = read("public/buyer-sw.js");
  assert.match(sw, /url\.pathname\.startsWith\("\/api\/"\)/);
});