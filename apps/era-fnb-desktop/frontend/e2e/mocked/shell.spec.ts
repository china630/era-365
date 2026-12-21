import { expect, test } from "@playwright/test";

test("login screen quit confirm and sticky status bar", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto("/?scenario=loggedOut");
  await expect(page.getByRole("heading", { name: "Təşkilat kodu" })).toBeVisible();
  const status = page.locator(".shell-statusbar");
  const box = await status.boundingBox();
  const viewport = page.viewportSize();
  expect(box && viewport && Math.abs(box.y + box.height - viewport.height) < 2).toBeTruthy();
  const overflow = await page.evaluate(() => getComputedStyle(document.body).overflow);
  expect(overflow).toBe("hidden");
  await page.getByRole("button", { name: "Proqramdan çıx" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(errors).toEqual([]);
  await page.screenshot({ path: "e2e/report-mocked/login-az.png" });
});

test("printer settings send a test page to the mock", async ({ page }) => {
  await page.goto("/?scenario=cashier");
  await page.getByRole("tab", { name: "Cihazlar və parametrlər" }).click();
  await page.getByRole("button", { name: "Printerlər", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Printerlər" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Printerlər" })).toBeVisible();
  await page.getByRole("button", { name: "Test səhifəsi" }).click();
  await expect(page.getByText("Test səhifəsi növbəyə düşdü")).toBeVisible();
  await page.screenshot({ path: "e2e/report-mocked/printers-az.png" });
});

test("russian cashier shell has no raw keys", async ({ page }) => {
  await page.goto("/?scenario=cashier&lang=ru");
  await expect(page.getByText("ERA F&B")).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Файл" })).toHaveCount(0);
  const html = await page.locator("body").innerText();
  expect(html).not.toContain("shell.file");
  expect(html).not.toContain("tabs.hall");
  await page.screenshot({ path: "e2e/report-mocked/cashier-ru.png" });
});
