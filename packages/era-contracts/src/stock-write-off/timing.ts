import { z } from "zod";

export const STOCK_WRITE_OFF_TIMING_MODES = [
  "DEFAULT",
  "NIGHT_AUDIT",
  "IMMEDIATE",
  "DISABLED",
  "LEGACY_PAY",
] as const;

export const stockWriteOffTimingModeSchema = z.enum(STOCK_WRITE_OFF_TIMING_MODES);
export type StockWriteOffTimingMode = z.infer<typeof stockWriteOffTimingModeSchema>;

export const stockWriteOffPolicySchema = z.object({
  organizationId: z.string().uuid(),
  satelliteKey: z.string().min(1),
  timingMode: stockWriteOffTimingModeSchema,
  pendingTimingMode: stockWriteOffTimingModeSchema.nullable().optional(),
  pendingEffectiveOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export type StockWriteOffPolicyDto = z.infer<typeof stockWriteOffPolicySchema>;

export const stockWriteOffPolicyPutSchema = z.object({
  organizationId: z.string().uuid(),
  satelliteKey: z.string().min(1),
  timingMode: stockWriteOffTimingModeSchema,
});

export const SATELLITE_STOCK_WRITE_OFF_KEYS = {
  HOTEL: "industry_hotel_pms",
  FNB: "industry_fnb_pos",
  CLINIC: "industry_clinic",
  RETAIL: "industry_retail_pos",
  WHOLESALE: "industry_wholesale",
  CONSTRUCTION: "industry_construction",
  AUTO: "industry_auto_service",
  LOGISTICS: "industry_logistics",
} as const;

/** PR 6a implements FNB + hotel night-audit bridge only. */
export const STOCK_WRITE_OFF_SATELLITES_PR6B: readonly string[] = [
  SATELLITE_STOCK_WRITE_OFF_KEYS.CLINIC,
  SATELLITE_STOCK_WRITE_OFF_KEYS.RETAIL,
  SATELLITE_STOCK_WRITE_OFF_KEYS.WHOLESALE,
  SATELLITE_STOCK_WRITE_OFF_KEYS.CONSTRUCTION,
  SATELLITE_STOCK_WRITE_OFF_KEYS.AUTO,
  SATELLITE_STOCK_WRITE_OFF_KEYS.LOGISTICS,
];

export const fnbNightAuditOpenTicketSchema = z.object({
  ticketId: z.string().min(1),
  ticketNo: z.string().nullable().optional(),
  outletId: z.string().min(1),
  outletCode: z.string().min(1),
  tableLabel: z.string().nullable().optional(),
  waiterName: z.string().nullable().optional(),
  status: z.string().min(1),
  openedAt: z.string().datetime(),
  totalAzn: z.number(),
  deepLink: z.string().optional(),
});

export const fnbNightAuditStockLineSchema = z.object({
  ticketLineId: z.string().min(1),
  ticketId: z.string().min(1),
  sku: z.string().min(1),
  qty: z.number().positive(),
  warehouseCode: z.string().optional(),
  purpose: z.enum(["sale", "house_use", "comp"]).default("sale"),
  outletCode: z.string().min(1),
});

export const fnbNightAuditPostRequestSchema = z.object({
  organizationId: z.string().uuid(),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  runId: z.string().min(1),
});

export const fnbNightAuditPostResultSchema = z.object({
  postedCount: z.number().int().nonnegative(),
  needsSkuCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  warning: z.string().optional(),
});