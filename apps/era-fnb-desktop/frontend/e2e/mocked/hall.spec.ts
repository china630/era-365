import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("era.fnb.pos.uiMode", "classic"));
});

test("cashier opens a table, requires a modifier, and prints a precheck", async ({ page }) => {
  await page.goto("/?scenario=cashier");
  await page.getByRole("button", { name: "T1", exact: true }).click();
  await page.getByRole("button", { name: "Şorba" }).click();
  await page.getByRole("button", { name: "Əlavə et" }).click();
  await expect(page.getByRole("alert")).toHaveText("Məcburi əlavə seçilməlidir");
  await page.getByRole("checkbox", { name: "Böyük" }).check();
  await page.getByRole("button", { name: "Əlavə et" }).click();
  await expect(page.getByText("1 Şorba NEW")).toBeVisible();
  await page.getByRole("button", { name: "Göndər" }).click();
  await expect(page.getByText("1 Şorba FIRED")).toBeVisible();
  await page.getByRole("button", { name: "Ön çek" }).click();
  await expect(page.getByText("Cəm: 6.00")).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/hall-az.png" });
});

test("terminal without a local printer asks before a precheck", async ({ page }) => {
  await page.goto("/?scenario=noLocalPrinter");
  await page.getByRole("button", { name: "T1", exact: true }).click();
  await page.getByRole("button", { name: "Şorba" }).click();
  await page.getByRole("checkbox", { name: "Böyük" }).check();
  await page.getByRole("button", { name: "Əlavə et" }).click();
  await page.getByRole("button", { name: "Ön çek" }).click();
  await expect(page.getByRole("dialog", { name: "Printer bağlı deyil" })).toBeVisible();
  await page.getByRole("button", { name: "Ekranda göstər" }).click();
  await expect(page.locator("pre")).toContainText("ÖN ÇEK");
});

test("kiosk has no menubar and large tiles", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/?scenario=waiterKiosk");
  await expect(page.getByRole("menuitem", { name: "Fayl" })).toHaveCount(0);
  const tile = page.getByRole("button", { name: "T1", exact: true });
  const box = await tile.boundingBox();
  expect(box && box.height >= 56 && box.width >= 56).toBeTruthy();
  await page.screenshot({ path: "e2e/report-mocked/kiosk-az.png" });
});

test("checks tab filters and russian labels", async ({ page }) => {
  await page.goto("/?scenario=cashier&lang=ru");
  await page.getByRole("tab", { name: /Чеки/ }).click();
  await expect(page.getByRole("button", { name: "T3" })).toBeVisible();
  const html = await page.locator("body").innerText();
  expect(html).not.toContain("checks.table");
  await page.screenshot({ path: "e2e/report-mocked/checks-ru.png" });
});

test("offline table conflict stays visible", async ({ page }) => {
  await page.goto("/?scenario=tableConflict");
  await expect(page.getByRole("dialog", { name: "Masa konflikti" })).toBeVisible();
  await expect(page.getByText("tb1")).toBeVisible();
});

test("kiosk waiter switch asks for a PIN", async ({ page }) => {
  await page.goto("/?scenario=waiterKiosk");
  await page.getByRole("button", { name: "Ofisiantı dəyiş" }).click();
  await expect(page.getByRole("dialog", { name: "Ofisiantı dəyiş" })).toBeVisible();
  await expect(page.getByLabel("Ofisiant PIN")).toBeVisible();
});

test("usb unplug leaves an unknown print", async ({ page }) => {
  await page.goto("/?scenario=usbUnpluggedMidJob");
  await page.getByRole("button", { name: "T1", exact: true }).click();
  await page.getByRole("button", { name: "Şorba" }).click();
  await page.getByRole("checkbox", { name: "Böyük" }).check();
  await page.getByRole("button", { name: "Əlavə et" }).click();
  await page.getByRole("button", { name: "Ön çek" }).click();
  await expect(page.getByText("Çap tamamlanmaya bilər")).toBeVisible();
});
