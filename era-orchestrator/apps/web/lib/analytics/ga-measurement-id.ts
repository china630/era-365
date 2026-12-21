import { APP_HOST, SITE_HOST } from "../site/site-origins";

/** Production default for the public marketing site era-365.online. */
export const DEFAULT_GA_MEASUREMENT_ID = "G-7XNQ9WCV8F";

const GA_MEASUREMENT_ID_RE = /^G-[A-Z0-9]+$/i;

export type GaMeasurementEnv = {
  measurementId?: string;
  nodeEnv?: string;
};

function hostnameOf(host: string): string {
  return host.split(",")[0]?.trim().split(":")[0]?.trim().toLowerCase() ?? "";
}

/**
 * Resolve the GA4 measurement ID.
 * Empty string disables tracking. Unset uses the production default only when NODE_ENV is production.
 */
export function resolveGaMeasurementId(env: GaMeasurementEnv = {}): string | null {
  const raw =
    env.measurementId !== undefined
      ? env.measurementId
      : process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const nodeEnv = env.nodeEnv ?? process.env.NODE_ENV;

  if (raw === "") return null;

  const candidate = (raw ?? (nodeEnv === "production" ? DEFAULT_GA_MEASUREMENT_ID : "")).trim();
  if (!candidate || !GA_MEASUREMENT_ID_RE.test(candidate)) return null;
  return candidate;
}

/**
 * Marketing apex only. The same Next app also serves the cabinet on app.era-365.online.
 * Localhost loads GA only when NEXT_PUBLIC_GA_MEASUREMENT_ID is set to a non-empty value.
 */
export function shouldLoadMarketingGa(
  host: string,
  env: GaMeasurementEnv = {},
): boolean {
  const hostname = hostnameOf(host);
  if (hostname === SITE_HOST || hostname === `www.${SITE_HOST}`) return true;
  if (hostname === APP_HOST) return false;

  const raw =
    env.measurementId !== undefined
      ? env.measurementId
      : process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const local = hostname === "localhost" || hostname === "127.0.0.1";
  return local && Boolean(raw && raw.trim());
}
