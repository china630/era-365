import type { Page } from '@playwright/test';

export const DEFAULT_LOGIN = process.env.PLAYWRIGHT_LOGIN ?? 'admin';

/** Password must come from env — no hardcoded demo default. */
export function requirePlaywrightPassword(): string {
  const pw = process.env.PLAYWRIGHT_PASSWORD?.trim();
  if (!pw) {
    throw new Error(
      'PLAYWRIGHT_PASSWORD is required for hotel e2e (set in CI / local env)',
    );
  }
  return pw;
}

export const DEFAULT_PASSWORD = process.env.PLAYWRIGHT_PASSWORD ?? '';

/** Hotel PMS login form (EN labels from AuthLoginCard). */
export async function loginHotelPms(
  page: Page,
  login = DEFAULT_LOGIN,
  password = requirePlaywrightPassword(),
) {
  await page.goto('/login');
  await page.getByRole('textbox', { name: /username|email|phone|login|istifadəçi|логин/i }).fill(login);
  await page.getByRole('textbox', { name: /^password$|şifrə|пароль/i }).fill(password);
  await page.getByRole('button', { name: /sign in|daxil|войти/i }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30000 });
}
