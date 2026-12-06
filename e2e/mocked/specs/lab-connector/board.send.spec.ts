import { test, expect } from '@playwright/test';
import { seedLabConnectorSession } from '../../helpers/auth';

test.describe('board panel send UI', () => {
  test('shows panel groups and send actions', async ({ page }) => {
    await seedLabConnectorSession(page, 'az');
    await page.goto('/?scenario=rows5');
    await page.getByRole('row', { name: /Patient 1/i }).click();
    await expect(page.getByText('ÜKT', { exact: true }).first()).toBeVisible({ timeout: 8000 });
    await expect(page.getByText(/Sifarişsiz/)).toBeVisible({ timeout: 8000 });
    await expect(page.getByRole('button', { name: /^Göndər$/ }).first()).toBeVisible({ timeout: 8000 });
    await expect(page.getByText('Hazır', { exact: true }).first()).toBeVisible({ timeout: 8000 });
  });
});