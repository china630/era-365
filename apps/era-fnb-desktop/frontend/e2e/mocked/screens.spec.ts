import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("era.fnb.pos.uiMode", "classic"));
});

const shots = "/opt/cursor/artifacts";

test("capture six redesigned screens at 1440x900", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto("/?scenario=cashier");
  await page.getByRole("button", { name: "T1", exact: true }).click();
  await page.getByRole("button", { name: "Şorba" }).click();
  await page.getByRole("checkbox", { name: "Böyük" }).check();
  await page.getByRole("button", { name: "Əlavə et" }).click();
  await expect(page.getByText("1 Şorba NEW")).toBeVisible();
  await page.screenshot({ path: `${shots}/fnb-desktop-01-hall.png` });

  await page.goto("/?scenario=paySplit");
  await page.getByRole("button", { name: "T1", exact: true }).click();
  await page.getByRole("button", { name: "Ödəniş" }).click();
  await expect(page.getByRole("button", { name: "Tam" })).toBeVisible();
  await page.screenshot({ path: `${shots}/fnb-desktop-02-payment-split.png` });

  await page.goto("/?scenario=manager&lang=ru");
  await page.getByRole("tab", { name: /Оплаты/ }).click();
  await page.getByRole("button", { name: "T9", exact: true }).click();
  await page.getByRole("button", { name: "Вернуть наличными" }).click();
  await expect(page.getByRole("dialog", { name: "Действие менеджера" })).toBeVisible();
  await expect(page.getByLabel("PIN менеджера")).toBeVisible();
  await page.screenshot({ path: `${shots}/fnb-desktop-03-closed-check-modal.png` });

  await page.goto("/?scenario=kds");
  await expect(page.getByText("1 Şorba")).toBeVisible();
  await expect(page.getByText("2 Kabab")).toBeVisible();
  await page.screenshot({ path: `${shots}/fnb-desktop-04-kds.png` });

  await page.goto("/?scenario=manager&lang=ru");
  await page.getByRole("tab", { name: "Смена" }).click();
  await expect(page.getByRole("heading", { name: "Смена" })).toBeVisible();
  await page.screenshot({ path: `${shots}/fnb-desktop-05-shift.png` });

  await page.goto("/?scenario=printersPilot3usb1kitchen&lang=ru");
  await page.getByRole("tab", { name: "Устройства и настройки" }).click();
  await expect(page.getByRole("heading", { name: "Принтеры" })).toBeVisible();
  await page.screenshot({ path: `${shots}/fnb-desktop-06-devices.png` });
});
