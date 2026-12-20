import { expect, test } from "@playwright/test";

const shots = "/opt/cursor/artifacts";

test("elektra three-screen till and classic switch", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?scenario=cashier&lang=ru");
  await expect(page.getByRole("button", { name: "Main hall" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Garden terrace" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lobby cafe" })).toBeVisible();
  await page.screenshot({ path: `${shots}/desktop-01-outlets.png` });

  await page.getByRole("button", { name: "Main hall" }).click();
  await expect(page.getByRole("button", { name: "T1", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "T30", exact: true })).toBeVisible();
  const t1 = await page.getByRole("button", { name: "T1", exact: true }).boundingBox();
  const t10 = await page.getByRole("button", { name: "T10", exact: true }).boundingBox();
  expect(t1 && t10 && Math.abs(t1.y - t10.y) < 8).toBeTruthy();
  await page.screenshot({ path: `${shots}/desktop-02-hall-elektra.png` });

  await page.getByRole("button", { name: "T3", exact: true }).click();
  await expect(page.getByRole("button", { name: "← Зал" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Şorba" })).toBeVisible();
  await page.screenshot({ path: `${shots}/desktop-03-order-elektra.png` });

  await page.getByRole("button", { name: "Elektra-стиль" }).click();
  await expect(page.getByRole("button", { name: "T1", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Şorba" })).toBeVisible();
  await page.screenshot({ path: `${shots}/desktop-04-classic-mode.png` });
});
