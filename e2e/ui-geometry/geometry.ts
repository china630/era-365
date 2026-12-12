import { expect, type Locator, type Page } from '@playwright/test';
import type { GeometryConsole } from './console';

export type GeometryCheckOptions = {
  /** Defaults to the document body. */
  root?: Locator;
  capture?: GeometryConsole;
  svgMaxPx?: number;
  controlMaxPx?: number;
  /** Visible lists taller than the viewport of a non-scrolling parent fail above this row count. */
  listRowLimit?: number;
};

type Problem = { kind: string; detail: string };

const ALLOW = '[data-ui-geometry-allow]';

export async function collectUiGeometryProblems(
  page: Page,
  options: GeometryCheckOptions = {},
): Promise<Problem[]> {
  const dialogs = page.getByRole('dialog');
  let topDialog: Locator | null = null;
  if (!options.root) {
    const dialogCount = await dialogs.count();
    for (let i = dialogCount - 1; i >= 0; i -= 1) {
      const candidate = dialogs.nth(i);
      if (await candidate.isVisible()) {
        topDialog = candidate;
        break;
      }
    }
  }
  const root = options.root ?? topDialog ?? page.locator('body');
  const svgMax = options.svgMaxPx ?? 40;
  const controlMax = options.controlMaxPx ?? 32;
  const listRowLimit = options.listRowLimit ?? 50;
  const problems: Problem[] = [];

  const measured = await root.evaluate(
    (scope, limits) => {
      const allowSel = limits.allow;
      const visible = (el: Element) => {
        if (el.getAttribute('aria-hidden') === 'true') return false;
        const box = el.getBoundingClientRect();
        if (box.width <= 1 || box.height <= 1) return false;
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none') return false;
        return true;
      };
      const allowed = (el: Element) => Boolean(el.closest(allowSel));
      const out: Problem[] = [];

      const svgHosts = scope.querySelectorAll(
        'button svg, a svg, [role="dialog"] svg, ul svg, ol svg, table svg, [role="listbox"] svg',
      );
      svgHosts.forEach((node) => {
        const svg = node as SVGElement;
        if (!visible(svg) || allowed(svg)) return;
        const box = svg.getBoundingClientRect();
        if (box.width > limits.svgMax || box.height > limits.svgMax) {
          out.push({
            kind: 'svg',
            detail: `svg ${Math.round(box.width)}x${Math.round(box.height)} exceeds ${limits.svgMax}px`,
          });
        }
      });

      scope.querySelectorAll('input[type="checkbox"], input[type="radio"]').forEach((node) => {
        const input = node as HTMLInputElement;
        if (!visible(input) || allowed(input)) return;
        const box = input.getBoundingClientRect();
        const parent = input.parentElement?.getBoundingClientRect();
        const stretched =
          parent != null && parent.width > limits.controlMax * 2 && box.width > parent.width * 0.8;
        if (box.width > limits.controlMax || box.height > limits.controlMax || stretched) {
          out.push({
            kind: 'checkbox',
            detail: `${input.type} ${Math.round(box.width)}x${Math.round(box.height)} exceeds ${limits.controlMax}px`,
          });
        }
      });

      const doc = document.documentElement;
      if (doc.scrollWidth > window.innerWidth + 2) {
        out.push({
          kind: 'overflow',
          detail: `document scrollWidth ${doc.scrollWidth} > viewport ${window.innerWidth}`,
        });
      }

      scope.querySelectorAll('[role="dialog"]').forEach((dialog) => {
        if (!visible(dialog)) return;
        const box = dialog.getBoundingClientRect();
        if (dialog.scrollWidth > dialog.clientWidth + 2) {
          out.push({
            kind: 'overflow',
            detail: `dialog scrollWidth ${dialog.scrollWidth} > clientWidth ${dialog.clientWidth}`,
          });
        }
        if (box.right > window.innerWidth + 2 || box.left < -2) {
          out.push({
            kind: 'overflow',
            detail: 'dialog extends past the viewport horizontally',
          });
        }
      });

      document.querySelectorAll('[role="listbox"]').forEach((list) => {
        if (scope.contains(list) || !visible(list)) return;
        list.querySelectorAll('svg').forEach((node) => {
          const svg = node as SVGElement;
          if (!visible(svg) || allowed(svg)) return;
          const box = svg.getBoundingClientRect();
          if (box.width > limits.svgMax || box.height > limits.svgMax) {
            out.push({
              kind: 'svg',
              detail: `svg ${Math.round(box.width)}x${Math.round(box.height)} exceeds ${limits.svgMax}px`,
            });
          }
        });
      });

      const lists = [
        ...scope.querySelectorAll('table, ul, ol, [role="listbox"]'),
        ...[...document.querySelectorAll('[role="listbox"]')].filter((list) => !scope.contains(list)),
      ];
      lists.forEach((list) => {
        const rows = list.querySelectorAll('tr, li, [role="option"]').length;
        if (rows <= limits.listRowLimit) return;
        let node: HTMLElement | null = list as HTMLElement;
        while (node) {
          const style = getComputedStyle(node);
          const clips = style.overflowY === 'hidden' || style.overflowY === 'clip';
          if (clips && node.scrollHeight > node.clientHeight + 2) {
            out.push({
              kind: 'clipped-list',
              detail: `list with ${rows} rows is clipped (overflow ${style.overflowY})`,
            });
            return;
          }
          if (style.overflowY === 'auto' || style.overflowY === 'scroll') return;
          node = node.parentElement;
        }
      });

      const labels = new Map<string, number>();
      scope.querySelectorAll('label').forEach((label) => {
        if (!visible(label)) return;
        const text = (label.textContent || '')
          .replace(/\*/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!text || text.length > 80) return;
        labels.set(text, (labels.get(text) ?? 0) + 1);
      });
      labels.forEach((count, text) => {
        if (count > 1) {
          out.push({ kind: 'duplicate', detail: `field label "${text}" appears ${count} times` });
        }
      });

      return out;
    },
    { svgMax, controlMax, listRowLimit, allow: ALLOW },
  );
  problems.push(...measured);

  const dialogCount = await dialogs.count();
  for (let i = 0; i < dialogCount; i += 1) {
    const dialog = dialogs.nth(i);
    if (!(await dialog.isVisible())) continue;
    const actions = dialog.getByRole('button', { name: /save|book|add|register/i });
    const actionCount = await actions.count();
    for (let j = 0; j < actionCount; j += 1) {
      const button = actions.nth(j);
      if (!(await button.isVisible())) continue;
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      if (!box) continue;
      const viewport = page.viewportSize();
      const width = viewport?.width ?? 1440;
      const height = viewport?.height ?? 900;
      if (
        box.x < -2 ||
        box.y < -2 ||
        box.x + box.width > width + 2 ||
        box.y + box.height > height + 2
      ) {
        problems.push({
          kind: 'overflow',
          detail: `save button outside viewport at ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}`,
        });
      }
    }
  }

  const controls = root.locator('button, input, select, textarea');
  const boxes: { x: number; y: number; w: number; h: number; area: number }[] = [];
  const controlCount = Math.min(await controls.count(), 80);
  for (let i = 0; i < controlCount; i += 1) {
    const control = controls.nth(i);
    if (!(await control.isVisible())) continue;
    const box = await control.boundingBox();
    if (!box) continue;
    const area = box.width * box.height;
    if (area < 2000) continue;
    boxes.push({ x: box.x, y: box.y, w: box.width, h: box.height, area });
  }
  for (let a = 0; a < boxes.length; a += 1) {
    for (let b = a + 1; b < boxes.length; b += 1) {
      const left = boxes[a];
      const right = boxes[b];
      const overlapW = Math.min(left.x + left.w, right.x + right.w) - Math.max(left.x, right.x);
      const overlapH = Math.min(left.y + left.h, right.y + right.h) - Math.max(left.y, right.y);
      if (overlapW < 12 || overlapH < 12) continue;
      const intersection = overlapW * overlapH;
      const smaller = Math.min(left.area, right.area);
      const larger = Math.max(left.area, right.area);
      if (intersection > smaller * 0.8 && intersection > larger * 0.8) {
        problems.push({
          kind: 'overlap',
          detail: `controls overlap by ${Math.round(overlapW)}x${Math.round(overlapH)}`,
        });
        break;
      }
    }
  }

  if (options.capture) {
    if (options.capture.pageErrors.length) {
      problems.push({
        kind: 'pageerror',
        detail: options.capture.pageErrors.join('\n'),
      });
    }
    if (options.capture.errors.length) {
      problems.push({
        kind: 'console',
        detail: options.capture.errors.join('\n'),
      });
    }
  }

  return problems;
}

export async function checkUiGeometryInvariants(
  page: Page,
  options: GeometryCheckOptions = {},
): Promise<void> {
  const problems = await collectUiGeometryProblems(page, options);
  const text = problems.map((problem) => `${problem.kind}: ${problem.detail}`).join('\n');
  expect(problems, text).toEqual([]);
}
