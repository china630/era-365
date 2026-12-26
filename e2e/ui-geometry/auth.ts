import type { Page } from '@playwright/test';
import { signStaffSession } from './session';

const PRESETS = 'outpatient,inpatient_day,sanatorium_clinical,wellness';

/** Matches `staffSessionCookieName` for geometry webServer ports. */
export function geometryStaffSessionCookie(baseURL: string): string {
  const port = new URL(baseURL).port;
  if (port === '3201') return 'era_hotel_session';
  if (port === '3203') return 'era_clinic_session';
  throw new Error(`geometryStaffSessionCookie: unsupported baseURL ${baseURL}`);
}

export async function seedGeometrySession(page: Page, baseURL: string): Promise<void> {
  const token = await signStaffSession();
  const host = new URL(baseURL).hostname;
  const sessionCookie = geometryStaffSessionCookie(baseURL);
  await page.context().addCookies([
    {
      name: sessionCookie,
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
