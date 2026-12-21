import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { defaultLocale, isLocale, type Locale } from "@era/i18n-common";
import { ERA_SITE_LOCALE_HEADER } from "./locale-path";

/**
 * Locale for App Router `not-found.tsx`. Next.js does not pass `params` into
 * that file, so the page must not destructure them.
 *
 * Order: middleware `x-era-locale`, then next-intl `getLocale()`, then `az`.
 * Never throws — `headers()` / `getLocale()` fail outside a request.
 */
export async function resolveNotFoundLocale(): Promise<Locale> {
  try {
    const headerStore = await headers();
    const fromHeader = headerStore.get(ERA_SITE_LOCALE_HEADER);
    if (isLocale(fromHeader)) return fromHeader;
  } catch {
    // No request context (static render, unit tests).
  }

  try {
    const fromIntl = await getLocale();
    if (isLocale(fromIntl)) return fromIntl;
  } catch {
    // next-intl request config is unavailable.
  }

  return defaultLocale;
}
