import { expect, test } from '@playwright/test';
import { searchCombobox } from '../../ui-geometry/specs/support';
import { exposeDialogs, openPixel, openPixelDialog, snap } from '../stabilize';

async function heading(page: import('@playwright/test').Page, name: RegExp | string) {
  await expect(page.getByRole('heading', { name }).first()).toBeVisible({ timeout: 45_000 });
}

test('transfers book form', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/transfers');
  await heading(page, 'Transfers');
  await page.getByRole('main').getByRole('button', { name: 'Book', exact: true }).click();
  const dialog = page.locator('[role="dialog"]').last();
  await expect(dialog).toBeVisible({ timeout: 20_000 });
  await exposeDialogs(page);
  await expect(dialog.getByText('Book transfer', { exact: true })).toBeVisible();
  await searchCombobox(page, 'Stay / guest', '060', /Guest 060/);
  await expect(dialog.getByText('Guest 060')).toBeVisible();
  await snap(page, 'hotel-transfers-book.png');
});

test('guest create modal', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/guests');
  await heading(page, 'Guest profiles');
  await openPixelDialog(page, 'Add guest');
  await snap(page, 'hotel-guest-create.png');
});

test('guest card passport scanner', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/guests');
  await heading(page, 'Guest profiles');
  await page.getByRole('button', { name: 'View profile' }).first().click();
  const card = page.locator('[role="dialog"]').last();
  await expect(card).toBeVisible({ timeout: 20_000 });
  await exposeDialogs(page);
  await card.getByRole('button', { name: 'ID Reader / Scanner' }).click();
  const scanner = page.locator('[role="dialog"]').filter({ hasText: 'Passport scanner' }).last();
  await expect(scanner).toBeVisible({ timeout: 15_000 });
  await expect(scanner.getByRole('button', { name: 'Choose File' })).toBeVisible();
  await snap(page, 'hotel-passport-scanner.png');
});

test('reservation create modal', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/?openReservation=1');
  const dialog = page.locator('[role="dialog"]').last();
  await expect(dialog).toBeVisible({ timeout: 45_000 });
  await exposeDialogs(page);
  await expect(dialog.getByText('Room booking', { exact: true })).toBeVisible();
  await snap(page, 'hotel-reservation-create.png');
});

test('rooms board', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/hk/rooms');
  await heading(page, 'Rooms');
  await page.getByRole('main').locator('input').first().fill('060');
  await expect(page.getByRole('cell', { name: '060' })).toBeVisible();
  await snap(page, 'hotel-rooms.png');
});

test('folio tab', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/?folioStay=stay-001');
  const dialog = page.locator('[role="dialog"]').last();
  await expect(dialog).toBeVisible({ timeout: 45_000 });
  await exposeDialogs(page);
  await expect(dialog.getByRole('button', { name: 'Edit folio routing' })).toBeVisible();
  await snap(page, 'hotel-folio.png');
});

test('master data room type form', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/settings/master-data');
  await heading(page, 'Room types');
  await openPixelDialog(page, /^Add$/);
  await snap(page, 'hotel-room-type.png');
});
