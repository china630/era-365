import type { Page } from '@playwright/test';

export type GeometryConsole = {
  errors: string[];
  pageErrors: string[];
};

const IGNORE = /favicon|Download the React DevTools|ResizeObserver loop/i;

export function attachGeometryConsole(page: Page): GeometryConsole {
  const capture: GeometryConsole = { errors: [], pageErrors: [] };
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    const url = msg.location()?.url ?? '';
    if (IGNORE.test(text) || IGNORE.test(url)) return;
    capture.errors.push(text);
  });
  page.on('pageerror', (err) => {
    const text = String(err);
    if (IGNORE.test(text)) return;
    capture.pageErrors.push(text);
  });
  return capture;
}
