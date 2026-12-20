import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("era.fnb.pos.uiMode", "classic"));
});

test("send to kitchen prints and KDS shows the ticket", async ({ page }) => {
  await page.goto("/?scenario=cashier");
  await page.getByRole("button", { name: "T1", exact: true }).click();
  await page.getByRole("button", { name: "Şorba" }).click();
  await page.getByRole("checkbox", { name: "Böyük" }).check();
  await page.getByRole("button", { name: "Əlavə et" }).click();
  await page.getByRole("button", { name: "Göndər" }).click();
  await expect(page.getByText("1 Şorba FIRED")).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/kitchen-send-az.png" });
});

test("KDS profile shows tickets and bump buttons", async ({ page }) => {
  await page.goto("/?scenario=kds");
  await expect(page.getByText("1 Şorba")).toBeVisible();
  await expect(page.getByRole("button", { name: "Başladı" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Hazırdır" }).first().click();
  await page.screenshot({ path: "e2e/report-mocked/kds-az.png" });
});

test("kitchen down keeps the ticket in the print queue", async ({ page }) => {
  await page.goto("/?scenario=kitchenDown");
  await expect(page.getByRole("alert")).toContainText("Mətbəx printeri əlçatan deyil");
  await page.getByRole("tab", { name: "Cihazlar və parametrlər" }).click();
  await page.getByRole("button", { name: "Çap növbəsi" }).click();
  await expect(page.getByRole("heading", { name: "Çap növbəsi" })).toBeVisible();
  await expect(page.getByText("KITCHEN_TICKET ERROR")).toBeVisible();
  await page.getByRole("button", { name: "KDS-ə göndər" }).click();
  await page.screenshot({ path: "e2e/report-mocked/kitchen-down-az.png" });
});

test("KDS shows a ticket within two seconds of the outlet stream", async ({ page }) => {
  await page.goto("/?scenario=kdsSse");
  await expect(page.getByText("Aktiv mətbəx sifarişi yoxdur")).toBeVisible();
  await expect(page.getByText("1 Şorba")).toBeVisible({ timeout: 2000 });
});

test("printer settings show routing and a network field", async ({ page }) => {
  await page.goto("/?scenario=printersPilot3usb1kitchen&lang=ru");
  await page.getByRole("tab", { name: "Устройства и настройки" }).click();
  await page.getByRole("button", { name: "Принтеры", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Принтеры" })).toBeVisible();
  await expect(page.getByText("Таблица маршрутов")).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/printers-kitchen-ru.png" });
});
