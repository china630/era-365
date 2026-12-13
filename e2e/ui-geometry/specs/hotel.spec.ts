import { expect, test } from '@playwright/test';
import { geometry, openApp, openDialog, searchCombobox } from './support';

async function heading(page: import('@playwright/test').Page, name: RegExp | string) {
  await expect(page.getByRole('heading', { name }).first()).toBeVisible({ timeout: 45_000 });
}

test('transfers form searches a stay past the first rows', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/transfers');
  await heading(page, 'Transfers');
  await geometry(page, capture);
  await page.getByRole('main').getByRole('button', { name: 'Book', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Book transfer' })).toBeVisible({ timeout: 20_000 });
  const dialog = page.getByRole('dialog').last();
  await expect(dialog.getByText('Stay / guest', { exact: true })).toHaveCount(1);
  await searchCombobox(page, 'Stay / guest', '060', /Guest 060/);
  await expect(dialog.getByText('Guest 060')).toBeVisible();
  await expect(dialog.locator('input[type="checkbox"]')).toHaveCount(0);
  await geometry(page, capture);
});

test('guest create modal', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/guests');
  await heading(page, 'Guest profiles');
  await openDialog(page, 'Add guest');
  await geometry(page, capture);
});

test('guest card opens the passport scan dialog without a camera', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/guests');
  await heading(page, 'Guest profiles');
  await page.getByRole('button', { name: 'View profile' }).first().click();
  await expect(page.getByRole('dialog').last()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'ID Reader / Scanner' }).click();
  const scanner = page.getByRole('dialog').filter({
    has: page.getByRole('heading', { name: 'Passport scanner' }),
  });
  await expect(scanner).toBeVisible({ timeout: 15_000 });
  await expect(scanner.getByRole('button', { name: 'Choose File' })).toBeVisible();
  await expect(scanner.locator('video')).toHaveCount(0);
  await expect(scanner.getByText('FIN / personal number')).toHaveCount(0);
  await geometry(page, capture);

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  await scanner.locator('input[type="file"]').setInputFiles({
    name: 'passport.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await expect(scanner.getByRole('button', { name: 'Zoom in' })).toBeVisible();
  await expect(scanner.getByRole('button', { name: 'Zoom out' })).toBeVisible();
  await expect(scanner.getByRole('button', { name: 'Fit' })).toBeVisible();
  await expect(scanner.getByRole('button', { name: 'Select MRZ' })).toBeVisible();
  await expect(scanner.getByRole('button', { name: 'Move' })).toBeVisible();
  await expect(scanner.getByRole('status', { name: 'Zoom 100%' })).toBeVisible();
  await scanner.getByRole('button', { name: 'Zoom in' }).click();
  await expect(scanner.getByRole('status', { name: 'Zoom 120%' })).toBeVisible();
  await scanner.getByRole('button', { name: 'Fit' }).click();
  await expect(scanner.getByRole('status', { name: 'Zoom 100%' })).toBeVisible();
  await expect(scanner.locator('video')).toHaveCount(0);
  const zoomIn = scanner.getByRole('button', { name: 'Zoom in' });
  const box = await zoomIn.boundingBox();
  expect(box?.width ?? 0).toBeLessThanOrEqual(48);
  expect(box?.height ?? 0).toBeLessThanOrEqual(40);
  await geometry(page, capture);
});

test('group booking can add a responsible person', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/?groupBooking=1');
  const dialog = page.getByRole('dialog').last();
  await expect(dialog.getByRole('heading', { name: 'Group booking' })).toBeVisible({ timeout: 45_000 });
  const add = dialog.getByTestId('booker-guest-add');
  await expect(add).toBeVisible();
  const box = await add.boundingBox();
  expect(box?.width ?? 0).toBeLessThanOrEqual(40);
  expect(box?.height ?? 0).toBeLessThanOrEqual(40);
  const booker = dialog.getByRole('textbox', { name: 'Booker / contact guest' });
  await booker.click();
  await booker.fill('Zzzz Person');
  await expect(page.getByTestId('catalog-no-match-create')).toBeVisible();
  await page.getByTestId('catalog-no-match-create').click();
  const create = page.getByRole('dialog', { name: 'New person' });
  await expect(create).toBeVisible();
  await expect(create.getByLabel('First name')).toHaveValue('Zzzz');
  await expect(create.getByLabel('Last name')).toHaveValue('Person');
  await expect(create.getByLabel('Phone')).toBeVisible();
  await expect(create.getByLabel('Email')).toBeVisible();
  await geometry(page, capture);
});

test('group reservations stay one row tall and open the group tab', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/fo/groups');
  await heading(page, 'Group reservations');
  await expect(page.getByTestId('group-rooms-count').first()).toHaveText('20');
  await expect(page.getByTestId('group-responsible').first()).toHaveText('Booker One');
  await expect(page.getByText('ABV 01')).toHaveCount(0);
  const row = page.locator('tr', { has: page.getByTestId('group-rooms-count') }).first();
  const box = await row.boundingBox();
  expect(box?.height ?? 999).toBeLessThan(72);
  await geometry(page, capture);
  await row.click();
  await expect(page.getByTestId('group-master-chip')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('group-master-panel')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bulk change dates' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel group' })).toBeVisible();
  const chipBox = await page.getByTestId('group-master-chip').boundingBox();
  expect(chipBox?.height ?? 999).toBeLessThanOrEqual(40);
  await geometry(page, capture);
});

test('reservation create modal', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/?openReservation=1');
  await expect(page.getByRole('dialog').last()).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole('heading', { name: 'Room booking' })).toBeVisible();
  await geometry(page, capture);
});

test('rooms board filters a room past the first fifty', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/hk/rooms');
  await heading(page, 'Rooms');
  await page.getByRole('main').locator('input').first().fill('060');
  await expect(page.getByRole('cell', { name: '060' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '001' })).toHaveCount(0);
  await geometry(page, capture);
});

test('folio tab on the reservation card', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/?folioStay=stay-001');
  const dialog = page.getByRole('dialog').last();
  await expect(dialog).toBeVisible({ timeout: 45_000 });
  await expect(dialog.getByRole('button', { name: 'Edit folio routing' })).toBeVisible();
  await geometry(page, capture);
});

test('master data room type form', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/settings/master-data');
  await heading(page, 'Room types');
  await openDialog(page, /^Add$/);
  await geometry(page, capture);
});
