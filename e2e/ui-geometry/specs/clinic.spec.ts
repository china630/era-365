import { expect, test } from '@playwright/test';
import { geometry, openApp, openDialog, searchCombobox } from './support';

async function heading(page: import('@playwright/test').Page, name: RegExp | string) {
  await expect(page.getByRole('heading', { name }).first()).toBeVisible({ timeout: 45_000 });
}

test('patient create form', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/patients');
  await heading(page, 'Patient registry');
  await openDialog(page, /^Add$/);
  await expect(page.getByRole('heading', { name: 'Register patient' })).toBeVisible();
  await expect(page.getByRole('dialog').getByText('First name *', { exact: true })).toHaveCount(1);
  await geometry(page, capture);
});

test('patient card edit form', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/patients/guest-001');
  await heading(page, 'Open card');
  await openDialog(page, /^Edit$/);
  await expect(page.getByRole('heading', { name: 'Edit patient' })).toBeVisible();
  await geometry(page, capture);
});

test('appointment form searches a service past fifty options', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/appointments');
  await heading(page, 'Doctor appointments');
  await geometry(page, capture);
  await openDialog(page, 'New appointment');
  await searchCombobox(page, 'Visit service', 'Service 060', /Service 060/);
  await geometry(page, capture);
});

test('lab order form searches a guest past fifty options', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/lab-orders');
  await heading(page, 'Analyses');
  await openDialog(page, 'New analysis');
  await searchCombobox(page, /^Guest$/, 'P060', /Guest 060/);
  await geometry(page, capture);
});

test('reception queue', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/reception/queue');
  await heading(page, 'Reception queue');
  await expect(page.getByRole('button', { name: 'Call next' })).toBeVisible();
  await geometry(page, capture);
});

test('cashier desk', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/cashier');
  await heading(page, 'Clinic cashier');
  await geometry(page, capture);
});

test('doctor desk', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/doctor');
  await heading(page, 'Doctor desk');
  await geometry(page, capture);
});

test('program templates keep one quota editor open', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/admin/program-templates');
  await heading(page, 'Sanatorium packages');
  await geometry(page, capture);

  const fixedRow = page.getByRole('row', { name: /PKG-FIXED/ });
  await fixedRow.getByRole('button', { name: 'Edit' }).click();
  const fixedDialog = page.getByRole('dialog').last();
  await expect(fixedDialog.getByRole('heading', { name: 'Blocks & quota knots' })).toBeVisible();
  await expect(fixedDialog.getByText('Custom nights')).toBeVisible();
  await expect(fixedDialog.getByRole('heading', { name: 'Convert to dynamic' })).toHaveCount(0);
  await expect(fixedDialog.getByText('Block quota mode', { exact: true })).toHaveCount(0);
  await geometry(page, capture);

  await fixedDialog.getByRole('button', { name: 'Convert to dynamic' }).click();
  const convertDialog = page.getByRole('dialog').last();
  await expect(convertDialog.getByRole('heading', { name: 'Convert to dynamic' })).toBeVisible();
  await expect(convertDialog.getByText('Block quota mode', { exact: true })).toBeVisible();
  await expect(convertDialog.getByText('Blocks & quota knots')).toHaveCount(0);
  await expect(convertDialog.getByText('Custom nights')).toHaveCount(0);
  await geometry(page, capture);
  await convertDialog.getByRole('button', { name: 'Close' }).click();
  await fixedDialog.getByRole('button', { name: 'Close' }).click();

  const dailyRow = page.getByRole('row', { name: /PKG-DAILY/ });
  await dailyRow.getByRole('button', { name: 'Edit' }).click();
  const dailyDialog = page.getByRole('dialog').last();
  await expect(dailyDialog.getByRole('heading', { name: 'Blocks and quota modes' })).toBeVisible();
  await expect(dailyDialog.getByText('Block quota mode', { exact: true })).toBeVisible();
  await expect(dailyDialog.getByText('Blocks & quota knots')).toHaveCount(0);
  await expect(dailyDialog.getByText('Custom nights')).toHaveCount(0);
  await expect(dailyDialog.getByRole('button', { name: 'Convert to dynamic' })).toHaveCount(0);
  await dailyDialog.getByRole('button', { name: 'Edit' }).click();
  const blockDialog = page.getByRole('dialog').last();
  await expect(blockDialog.getByRole('heading', { name: 'Edit entitlement block' })).toBeVisible();
  await expect(blockDialog.getByText('Quota basis', { exact: true })).toHaveCount(0);
  await expect(blockDialog.getByText('Block quota mode', { exact: true })).toBeVisible();
  await geometry(page, capture);
});

test('bonus report groups a block and opens custom block settings', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/reports/bonus');
  await heading(page, 'Bonus calculation');
  await expect(page.getByText('Doctor One').first()).toBeVisible();
  await expect(page.getByText('Doctors').first()).toBeVisible();
  await openDialog(page, 'Settings');
  const dialog = page.getByRole('dialog').last();
  await expect(dialog.getByRole('button', { name: 'Add block' })).toBeVisible();
  await expect(dialog.getByText('Ultrasound doctor')).toHaveCount(0);
  await expect(dialog.getByText('Lab doctor')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Add block' }).click();
  await expect(dialog.getByPlaceholder('Block')).toBeVisible();
  await geometry(page, capture);
});

test('lab patient board', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/lis/patient-board');
  await heading(page, 'Lab patient board');
  await geometry(page, capture);
});
