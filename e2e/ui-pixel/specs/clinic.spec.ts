import { expect, test } from '@playwright/test';
import { searchCombobox } from '../../ui-geometry/specs/support';
import { exposeDialogs, openPixel, openPixelDialog, snap } from '../stabilize';

async function heading(page: import('@playwright/test').Page, name: RegExp | string) {
  await expect(page.getByRole('heading', { name }).first()).toBeVisible({ timeout: 45_000 });
}

test('patient create form', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/patients');
  await heading(page, 'Patient registry');
  await openPixelDialog(page, /^Add$/);
  await expect(page.locator('[role="dialog"]').last().getByText('Register patient', { exact: true })).toBeVisible();
  await snap(page, 'clinic-patient-register.png');
});

test('patient card edit form', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/patients/guest-001');
  await heading(page, 'Open card');
  await openPixelDialog(page, /^Edit$/);
  await expect(page.locator('[role="dialog"]').last().getByText('Edit patient', { exact: true })).toBeVisible();
  await snap(page, 'clinic-patient-edit.png');
});

test('appointment form', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/appointments');
  await heading(page, 'Doctor appointments');
  await openPixelDialog(page, 'New appointment');
  await exposeDialogs(page);
  await searchCombobox(page, 'Visit service', 'Service 060', /Service 060/);
  await snap(page, 'clinic-appointment.png');
});

test('lab order form', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/lab-orders');
  await heading(page, 'Analyses');
  await openPixelDialog(page, 'New analysis');
  await exposeDialogs(page);
  await searchCombobox(page, /^Guest$/, 'P060', /Guest 060/);
  await snap(page, 'clinic-lab-order.png');
});

test('reception queue', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/reception/queue');
  await heading(page, 'Reception queue');
  await expect(page.getByRole('button', { name: 'Call next' })).toBeVisible();
  await snap(page, 'clinic-reception.png');
});

test('cashier desk', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/cashier');
  await heading(page, 'Clinic cashier');
  await snap(page, 'clinic-cashier.png');
});

test('doctor desk', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/doctor');
  await heading(page, 'Doctor desk');
  await snap(page, 'clinic-doctor.png');
});

test('lab patient board', async ({ page, baseURL }) => {
  await openPixel(page, baseURL!, '/lis/patient-board');
  await heading(page, 'Lab patient board');
  await snap(page, 'clinic-lab-board.png');
});
