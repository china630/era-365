import { expect, test } from '@playwright/test';
import { attachGeometryConsole } from '../console';
import { checkUiGeometryInvariants, collectUiGeometryProblems } from '../geometry';

async function paint(page: import('@playwright/test').Page, html: string) {
  const capture = attachGeometryConsole(page);
  await page.setContent(`<!doctype html><meta charset="utf-8"><body>${html}</body>`, {
    waitUntil: 'domcontentloaded',
  });
  return capture;
}

test('helper passes a sized icon and checkbox', async ({ page }) => {
  const capture = await paint(
    page,
    `<button type="button"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" style="width:16px;height:16px"></svg></button>
     <input type="checkbox" style="width:16px;height:16px">`,
  );
  await checkUiGeometryInvariants(page, { capture });
});

test('helper fails on a giant svg', async ({ page }) => {
  const capture = await paint(
    page,
    `<button type="button"><svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" style="width:200px;height:200px"></svg></button>`,
  );
  await expect(checkUiGeometryInvariants(page, { capture })).rejects.toThrow(/svg/i);
});

test('helper fails on a stretched checkbox', async ({ page }) => {
  const capture = await paint(
    page,
    `<div style="width:420px"><input type="checkbox" style="width:100%;height:36px"></div>`,
  );
  await expect(checkUiGeometryInvariants(page, { capture })).rejects.toThrow(/checkbox/i);
});

test('helper fails when a long list is clipped', async ({ page }) => {
  const rows = Array.from({ length: 60 }, (_, index) => `<li>Row ${index + 1}</li>`).join('');
  const capture = await paint(
    page,
    `<div style="height:48px;overflow:hidden"><ul>${rows}</ul></div>`,
  );
  const problems = await collectUiGeometryProblems(page, { capture });
  expect(problems.some((problem) => problem.kind === 'clipped-list')).toBe(true);
});

test('helper allows an explicitly marked illustration', async ({ page }) => {
  const capture = await paint(
    page,
    `<button type="button" data-ui-geometry-allow="illustration"><svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" style="width:200px;height:200px"></svg></button>`,
  );
  await checkUiGeometryInvariants(page, { capture });
});

test('helper fails on duplicate field labels', async ({ page }) => {
  const capture = await paint(
    page,
    `<label>Guest name <input></label><label>Guest name <input></label>`,
  );
  await expect(checkUiGeometryInvariants(page, { capture })).rejects.toThrow(/duplicate/i);
});

test('helper fails on a pageerror', async ({ page }) => {
  const capture = attachGeometryConsole(page);
  await page.setContent('<!doctype html><body><button>Ok</button></body>');
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('geometry boom');
    }, 0);
  });
  await page.waitForTimeout(50);
  await expect(checkUiGeometryInvariants(page, { capture })).rejects.toThrow(/pageerror/i);
});
