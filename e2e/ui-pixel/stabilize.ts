import { expect, type Page } from '@playwright/test';
import { seedGeometrySession } from '../ui-geometry/auth';
import { installGeometryMocks } from '../ui-geometry/mocks';

/** Fixed wall time. Timers keep running so dialogs and effects are not stuck. */
const PIXEL_CLOCK_MS = Date.parse('2026-12-12T09:00:00+04:00');

const STABILIZE = (fixedMs: number) => {
  const bootNow = () => {
    const RealDate = Date;
    function FrozenDate(this: Date, ...args: unknown[]) {
      if (!new.target) return new RealDate(fixedMs).toString();
      if (args.length === 0) return new RealDate(fixedMs);
      return new RealDate(...(args as ConstructorParameters<typeof Date>));
    }
    FrozenDate.now = () => fixedMs;
    FrozenDate.parse = RealDate.parse.bind(RealDate);
    FrozenDate.UTC = RealDate.UTC.bind(RealDate);
    FrozenDate.prototype = RealDate.prototype;
    window.Date = FrozenDate as DateConstructor;

    const id = 'era-pixel-stabilize';
    const hideDevtools = () => {
      document.querySelectorAll('nextjs-portal').forEach((node) => {
        (node as HTMLElement).style.setProperty('display', 'none', 'important');
      });
    };
    const apply = () => {
      hideDevtools();
      if (document.getElementById(id)) return;
      const style = document.createElement('style');
      style.id = id;
      style.textContent = [
        'html { scroll-behavior: auto !important; }',
        'nextjs-portal { display: none !important; }',
        'body, button, input, textarea, select, option, label, p, span, a, h1, h2, h3, h4, td, th, li, div {',
        '  font-family: "Liberation Sans", sans-serif !important;',
        '}',
        '*, *::before, *::after {',
        '  animation-duration: 0s !important;',
        '  animation-delay: 0s !important;',
        '  transition-duration: 0s !important;',
        '  transition-delay: 0s !important;',
        '  caret-color: transparent !important;',
        '}',
      ].join('\n');
      (document.head || document.documentElement).appendChild(style);
    };
    const expose = () => {
      document.querySelectorAll('[aria-hidden="true"]').forEach((node) => {
        if (node.getAttribute('role') === 'dialog' || node.querySelector('[role="dialog"]')) {
          node.removeAttribute('aria-hidden');
        }
      });
    };
    apply();
    document.addEventListener('DOMContentLoaded', apply);
    new MutationObserver(() => {
      hideDevtools();
      expose();
    }).observe(document.documentElement, { childList: true, subtree: true });
    new MutationObserver(expose).observe(document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-hidden'],
    });
  };

  const boot = () => {
    if (!document.documentElement || document.documentElement.dataset.eraPixel === '1') return;
    document.documentElement.dataset.eraPixel = '1';
    bootNow();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  boot();
};

/** Next dev overlay marks the open dialog's backdrop as aria-hidden, so role queries miss it. */
export async function exposeDialogs(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelectorAll('[aria-hidden="true"]').forEach((node) => {
      if (node.getAttribute('role') === 'dialog' || node.querySelector('[role="dialog"]')) {
        node.removeAttribute('aria-hidden');
      }
    });
  });
}

export async function openPixelDialog(page: Page, name: RegExp | string): Promise<void> {
  await page.getByRole('main').getByRole('button', { name }).click();
  const dialog = page.locator('[role="dialog"]').last();
  await expect(dialog).toBeVisible({ timeout: 20_000 });
  await exposeDialogs(page);
}

export async function openPixel(page: Page, baseURL: string, route: string): Promise<void> {
  await page.addInitScript(STABILIZE, PIXEL_CLOCK_MS);
  await installGeometryMocks(page);
  await seedGeometrySession(page, baseURL);
  const host = new URL(baseURL).hostname;
  await page.context().addCookies([
    { name: 'era_i18n_lang', value: 'en', domain: host, path: '/', secure: false, sameSite: 'Lax' },
  ]);
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  await expect(page).not.toHaveURL(/\/login/, { timeout: 45_000 });
  await expect(page.getByText('Geometry Org').first()).toBeVisible({ timeout: 45_000 });
}

export async function snap(page: Page, name: string): Promise<void> {
  await exposeDialogs(page);
  await page.evaluate(async () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  });
  await expect(page).toHaveScreenshot(name);
}
