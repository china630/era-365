import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("era.fnb.pos.uiMode", "classic"));
});

async function openSoup(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "T1", exact: true }).click();
  await page.getByRole("button", { name: "Şorba" }).click();
  await page.getByRole("checkbox", { name: "Böyük" }).check();
  await page.getByRole("button", { name: "Əlavə et" }).click();
  await page.getByRole("button", { name: "Ödəniş" }).click();
}

test("split cash and two cards closes a 100 check", async ({ page }) => {
  await page.goto("/?scenario=paySplit");
  await page.getByRole("button", { name: "T1", exact: true }).click();
  await page.getByRole("button", { name: "Ödəniş" }).click();
  await page.getByLabel("Məbləğ").first().fill("30");
  await page.getByLabel("Verilən nağd").fill("30");
  await page.getByRole("button", { name: "Tender əlavə et" }).click();
  await page.getByLabel("Məbləğ").nth(1).fill("50");
  await page.getByRole("button", { name: "Tender əlavə et" }).click();
  await page.getByLabel("Məbləğ").nth(2).fill("20");
  await expect(page.getByLabel("RRN")).toHaveCount(0);
  await page.getByRole("button", { name: "Çeki bağla" }).click();
  await page.getByRole("tab", { name: /Ödənişlər/ }).click();
  await expect(page.getByRole("cell", { name: "NOT_CONFIGURED" })).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/pay-split-az.png" });
});

test("RRN fields appear only when bank refs are enabled", async ({ page }) => {
  await page.goto("/?scenario=bankRef");
  await openSoup(page);
  await page.getByLabel("Ödəniş növü").selectOption("CARD");
  await expect(page.getByLabel("RRN")).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/pay-rrn-az.png" });
});

test("ECR_DIRECT offers a manual tender", async ({ page }) => {
  await page.goto("/?scenario=ecrDirect");
  await openSoup(page);
  await page.getByLabel("Ödəniş növü").selectOption("CARD");
  await page.getByRole("button", { name: "Çeki bağla" }).click();
  await expect(page.getByRole("alert")).toHaveText("Bank terminalı bu rejimdə qoşulmayıb");
  await page.getByRole("button", { name: "Əl ilə tender" }).click();
  await page.getByRole("button", { name: "Çeki bağla" }).click();
  await page.getByRole("tab", { name: /Ödənişlər/ }).click();
  await expect(page.getByRole("button", { name: "T1", exact: true })).toBeVisible();
});

test("room charge is disabled offline and needs a signature online", async ({ page }) => {
  await page.goto("/?scenario=offline");
  await openSoup(page);
  await expect(page.getByRole("button", { name: "Otaq və ya qonaq axtar" })).toBeDisabled();
  await expect(page.getByText("Otağa yazmaq yalnız onlayn mümkündür")).toBeVisible();
  await page.goto("/?scenario=cashier");
  await openSoup(page);
  await page.getByLabel("Otaq və ya qonaq").fill("201");
  await page.getByRole("button", { name: "Otaq və ya qonaq axtar" }).click();
  await page.getByRole("button", { name: /201/ }).click();
  await expect(page.getByRole("button", { name: "Otağa yaz" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "İmza kağızda alındı" }).check();
  await page.getByRole("button", { name: "Otağa yaz" }).click();
  await page.getByRole("tab", { name: /Ödənişlər/ }).click();
  await expect(page.getByRole("button", { name: "T1", exact: true })).toBeVisible();
});

test("closed check actions need the manager profile", async ({ page }) => {
  await page.goto("/?scenario=cashier");
  await openSoup(page);
  await page.getByRole("button", { name: "Çeki bağla" }).click();
  await expect(page.getByRole("button", { name: "Tenderi dəyiş" })).toBeDisabled();
  await page.goto("/?scenario=manager&lang=ru");
  await page.getByRole("tab", { name: /Оплаты/ }).click();
  await page.getByRole("button", { name: "T9", exact: true }).click();
  await expect(page.getByRole("button", { name: "Сменить тендер" })).toBeEnabled();
  await page.getByRole("button", { name: "Вернуть наличными" }).click();
  await expect(page.getByRole("dialog", { name: "Действие менеджера" })).toBeVisible();
  await page.getByLabel("PIN менеджера").fill(String(1000 + (Date.now() % 8000)));
  await page.getByLabel("Причина").fill("wrong tender");
  await page.getByRole("button", { name: "ОК" }).click();
  await page.screenshot({ path: "e2e/report-mocked/closed-ru.png" });
});

test("payment without a local printer uses the precheck dialog", async ({ page }) => {
  await page.goto("/?scenario=noLocalPrinter");
  await openSoup(page);
  await page.getByRole("button", { name: "Çeki bağla" }).click();
  await expect(page.getByRole("dialog", { name: "Printer bağlı deyil" })).toBeVisible();
  await page.getByRole("button", { name: "Ekranda göstər" }).click();
  await expect(page.locator("pre")).toContainText("ÖDƏNİŞ QƏBZİ");
});

test("hub route sends the check to reception", async ({ page }) => {
  await page.goto("/?scenario=hub");
  await openSoup(page);
  await page.getByRole("button", { name: "Otelə göndər" }).click();
  await page.getByRole("tab", { name: /Ödənişlər/ }).click();
  await expect(page.getByText("Otelə göndərildi / Fiskal: otel")).toBeVisible();
});
