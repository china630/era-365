import { expect, test } from "@playwright/test";

async function openShiftTab(page: import("@playwright/test").Page, scenario: string, lang = "az") {
  await page.goto(`/?scenario=${scenario}&lang=${lang}`);
  const tab = lang === "ru" ? "Смена" : lang === "en" ? "Shift" : "Növbə";
  await page.getByRole("tab", { name: tab }).click();
}

test("cashier shift board shows X totals and cash moves", async ({ page }) => {
  await openShiftTab(page, "shift");
  await expect(page.getByRole("heading", { name: "Növbə" })).toBeVisible();
  await expect(page.getByText("Gözlənilən nağd: 120.00")).toBeVisible();
  await expect(page.getByText("CASH: 20.00")).toBeVisible();
  await page.getByLabel("Məbləğ").fill("10");
  await page.getByRole("button", { name: "Mədaxil" }).click();
  await expect(page.getByText("Mədaxil: 10.00")).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/shift-az.png" });
});

test("open shift when none is open", async ({ page }) => {
  await openShiftTab(page, "shiftNone");
  await expect(page.getByText("Açıq kassa növbəsi yoxdur")).toBeVisible();
  await page.getByLabel("Başlanğıc kassa").fill("50");
  await page.getByRole("button", { name: "Növbəni aç" }).click();
  await expect(page.getByText("Gözlənilən nağd: 50.00")).toBeVisible();
});

test("Z is blocked when the outbox is not empty", async ({ page }) => {
  await openShiftTab(page, "shiftOutbox");
  await expect(page.getByText("Əvvəlcə növbədəki əməliyyatları göndərin")).toBeVisible();
  await expect(page.getByRole("button", { name: "Z / növbəni bağla" })).toBeDisabled();
  await page.getByRole("button", { name: "Növbədəki əməliyyatlar" }).click();
  await expect(page.getByRole("heading", { name: "Növbədəki əməliyyatlar" })).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/shift-outbox-az.png" });
});

test("manager gün sonu prints the cash sheet", async ({ page }) => {
  await openShiftTab(page, "manager", "ru");
  await expect(page.getByRole("heading", { name: "Конец дня" })).toBeVisible();
  await page.getByLabel("Свидетель открытия смены").fill("Leyla");
  await page.getByLabel("Свидетель пересчёта").fill("Nigar");
  await page.getByRole("button", { name: "Печать кассового листа" }).click();
  await expect(page.getByText("Продажи / чеки: 50.00 / 3")).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/day-close-ru.png" });
});

test("PER_SLIP policy changes the card reconcile form", async ({ page }) => {
  await openShiftTab(page, "perSlip");
  await expect(page.getByText("Hər slip üzrə")).toBeVisible();
  await expect(page.getByText("30.00 istinad yoxdur")).toBeVisible();
  await page.locator("main").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await page.screenshot({ path: "e2e/report-mocked/shift-perslip-az.png" });
});

test("update check notifies and manager can download", async ({ page }) => {
  await page.goto("/?scenario=updateAvailable");
  await page.getByRole("tab", { name: "Cihazlar və parametrlər" }).click();
  await page.getByRole("button", { name: "Əlaqə və yeniləmə" }).click();
  await page.getByRole("button", { name: "Yeniləməni yoxla" }).click();
  await expect(page.getByText("Yeniləmə mövcuddur: 0.1.5")).toBeVisible();
  await page.getByRole("button", { name: "Yeniləməni yüklə" }).click();
  await expect(page.getByText("Yeniləmə paketi yoxlanıb saxlanıldı")).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/update-az.png" });
});

test("russian shift board has no raw keys", async ({ page }) => {
  await openShiftTab(page, "shift", "ru");
  const html = await page.locator("body").innerText();
  expect(html).not.toContain("shift.");
  expect(html).not.toContain("tabs.shift");
  await page.screenshot({ path: "e2e/report-mocked/shift-ru.png" });
});
