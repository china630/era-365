import { z } from "zod";

/** Toggle keys for edge maintenance (shared with Traefik overlay + platform console). */
export const MAINTENANCE_SCOPE_IDS = [
  "global",
  "clinic",
  "hotel",
  "fnb",
  "finance",
  "crm",
  "hr",
  "warehouse",
  "procurement",
] as const;

export type MaintenanceScopeId = (typeof MAINTENANCE_SCOPE_IDS)[number];

export type MaintenanceLocalizedText = {
  az: string;
  ru: string;
  en: string;
};

const scopeFlagsSchema = z.object(
  Object.fromEntries(MAINTENANCE_SCOPE_IDS.map((id) => [id, z.boolean()])) as Record<
    MaintenanceScopeId,
    z.ZodBoolean
  >,
);

export const maintenanceStateSchema = z.object({
  scopes: scopeFlagsSchema,
  message: z.object({
    az: z.string(),
    ru: z.string(),
    en: z.string(),
  }),
  /** ISO-8601 instant or empty when unknown */
  estimatedEndAt: z.string().nullable(),
  updatedAt: z.string().optional(),
  updatedByUserId: z.string().optional(),
});

export type MaintenanceState = z.infer<typeof maintenanceStateSchema>;

export const MAINTENANCE_JSON_ERROR_CODE = "MAINTENANCE_MODE" as const;

export const MAINTENANCE_BYPASS_COOKIE_NAME = "era_maint_bypass" as const;

export const MAINTENANCE_BYPASS_TTL_SECONDS = 12 * 60 * 60;