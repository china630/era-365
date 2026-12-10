import { eraIntlMessageFallback, eraIntlOnError } from "./intl-error-handlers";

/**
 * Global next-intl time zone.
 * A container host clock (often UTC) is what use-intl calls ENVIRONMENT_FALLBACK
 * and logs as `Error: ENVIRONMENT_FALLBACK` in production when no timeZone is set.
 * This is a code constant, not an environment variable.
 */
export const ERA_INTL_TIME_ZONE = "Asia/Baku";

export type NextIntlTimeZoneSource = () =>
  | Promise<string | null | undefined>
  | string
  | null
  | undefined;

/** Use a caller-supplied IANA zone when it is valid; otherwise Asia/Baku. */
export function resolveIntlTimeZone(candidate: string | null | undefined): string {
  const timeZone = candidate?.trim();
  if (!timeZone) return ERA_INTL_TIME_ZONE;
  try {
    Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return ERA_INTL_TIME_ZONE;
  }
}

/**
 * Fields every ERA next-intl request config must return.
 * `timeZone` is always set so server `useTranslations` does not log ENVIRONMENT_FALLBACK.
 */
export async function buildEraIntlRequestConfig<TMessages>(input: {
  locale: string;
  messages: TMessages;
  resolveTimeZone?: NextIntlTimeZoneSource;
}): Promise<{
  locale: string;
  messages: TMessages;
  timeZone: string;
  onError: typeof eraIntlOnError;
  getMessageFallback: typeof eraIntlMessageFallback;
}> {
  let timeZone = ERA_INTL_TIME_ZONE;
  if (input.resolveTimeZone) {
    try {
      timeZone = resolveIntlTimeZone(await input.resolveTimeZone());
    } catch {
      timeZone = ERA_INTL_TIME_ZONE;
    }
  }
  return {
    locale: input.locale,
    messages: input.messages,
    timeZone,
    onError: eraIntlOnError,
    getMessageFallback: eraIntlMessageFallback,
  };
}
