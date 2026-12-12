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

test('lab patient board', async ({ page, baseURL }) => {
  const capture = await openApp(page, baseURL!, '/lis/patient-board');
  await heading(page, 'Lab patient board');
  await geometry(page, capture);
});
