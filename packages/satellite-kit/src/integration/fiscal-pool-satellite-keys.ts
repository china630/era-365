import { INDUSTRY_MODULE_BY_APP } from "./org-entitlement-gate";

/**
 * Orchestrator `Satellite.key` / pricing SATELLITE rows used by fiscal background drain
 * (`GET /v1/internal/satellite-pool/members?satelliteKey=`).
 */
export const FISCAL_QUEUE_POOL_BY_APP = {
  clinic: INDUSTRY_MODULE_BY_APP.clinic,
  fb: INDUSTRY_MODULE_BY_APP.fb,
  hotel: INDUSTRY_MODULE_BY_APP.hotel,
  retail: INDUSTRY_MODULE_BY_APP.retail,
  auto: INDUSTRY_MODULE_BY_APP.auto,
  wholesale: INDUSTRY_MODULE_BY_APP.wholesale,
} as const;

export type FiscalQueuePoolApp = keyof typeof FISCAL_QUEUE_POOL_BY_APP;

/** Repo-relative sources of truth for each app's pool fetcher (grep / CI guard). */
export const FISCAL_QUEUE_POOL_SOURCE_FILES: Record<FiscalQueuePoolApp, string> = {
  clinic: "era-clinic/src/lib/cron-organization-ids.ts",
  fb: "era-fnb-pos/src/lib/public-outlet.service.ts",
  hotel: "era-hotel-pms/src/lib/cron-organization-ids.ts",
  retail: "era-retail-pos/src/lib/fiscal-sale-queue.service.ts",
  auto: "era-auto-service/src/lib/cron-organization-ids.ts",
  wholesale: "era-wholesale/src/lib/fiscal-sale-queue.service.ts",
};