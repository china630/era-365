import { expect, type Page } from '@playwright/test';
import { seedGeometrySession } from '../auth';
import { attachGeometryConsole, type GeometryConsole } from '../console';
import { checkUiGeometryInvariants } from '../geometry';
import { installGeometryMocks } from '../mocks';

export async function openApp(
  page: Page,
  baseURL: string,
  path: string,
): Promise<GeometryConsole> {
  const capture = attachGeometryConsole(page);
  await installGeometryMocks(page);
  await seedGeometrySession(page, baseURL);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page).not.toHaveURL(/\/login/, { timeout: 45_000 });
  await expect(page.getByText('Geometry Org').first()).toBeVisible({ timeout: 45_000 });
  return capture;
}

export async function geometry(page: Page, capture: GeometryConsole) {
  await checkUiGeometryInvariants(page, { capture });
}

export async function openDialog(page: Page, name: RegExp | string) {
  await page.getByRole('main').getByRole('button', { name }).click();
  await expect(page.getByRole('dialog').last()).toBeVisible({ timeout: 20_000 });
}

/** Type into a catalog combobox and choose a row that sits past a 50-row window. */
export async function searchCombobox(page: Page, label: RegExp | string, query: string, option: RegExp | string) {
  const dialog = page.getByRole('dialog').last();
  const named = dialog.getByRole('textbox', { name: label });
  const input = (await named.count()) > 0 ? named : dialog.getByText(label, { exact: true }).locator('xpath=following::input[1]');
  await input.click();
  await input.fill(query);
  const row = page.getByRole('option', { name: option });
  await expect(row).toBeVisible({ timeout: 10_000 });
  await row.getByRole('button').click();
}
