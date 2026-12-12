import type { Page } from '@playwright/test';
import { signStaffSession } from './session';

const PRESETS = 'outpatient,inpatient_day,sanatorium_clinical,wellness';

export async function seedGeometrySession(page: Page, baseURL: string): Promise<void> {
  const token = await signStaffSession();
  const host = new URL(baseURL).hostname;
  await page.context().addCookies([
    {
      name: 'era_session',
      value: token,
      domain: host,
      path: '/',
      httpOnly: false,
      secure: false,
      sameSite: 'Lax',
    },
    { name: 'NEXT_LOCALE', value: 'en', domain: host, path: '/', secure: false, sameSite: 'Lax' },
    {
      name: 'era_clinic_presets',
      value: PRESETS,
      domain: host,
      path: '/',
      secure: false,
      sameSite: 'Lax',
    },
  ]);
}
