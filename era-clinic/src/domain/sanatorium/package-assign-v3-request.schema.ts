import { z } from "zod";

const lane = z.object({
  procedureCode: z.string().min(1),
  autoTarget: z.number().int().min(0).max(40),
  kind: z.enum(["package", "paid"]),
});

/** HTTP body for v3 preview/commit (Nest strips unknown keys — keep in sync with `V3Request`). */
export const packageAssignV3RequestSchema = z.object({
  baseVersion: z.string().optional(),
  lanes: z.array(lane).max(40).optional(),
  cellAdds: z
    .array(
      z.object({
        procedureCode: z.string().min(1),
        ymd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        confirmedPaid: z.boolean().optional(),
        cabinId: z.string().min(1).optional(),
        staffId: z.string().min(1).nullable().optional(),
      }),
    )
    .max(40)
    .optional(),
  moves: z
    .array(
      z.object({
        orderId: z.string().min(1),
        toYmd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        cabinId: z.string().min(1).optional(),
        staffId: z.string().min(1).nullable().optional(),
      }),
    )
    .max(40)
    .optional(),
  seatEdits: z
    .array(
      z.object({
        orderId: z.string().min(1),
        cabinId: z.string().min(1).optional(),
        staffId: z.string().min(1).nullable().optional(),
      }),
    )
    .max(40)
    .optional(),
  cancels: z.array(z.object({ orderId: z.string().min(1) })).max(40).optional(),
  unplacedPaidAdds: z
    .array(
      z.object({
        procedureCode: z.string().min(1),
        ymd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        confirmed: z.boolean().optional(),
      }),
    )
    .max(40)
    .optional(),
  unplacedPackageContinue: z.array(z.object({ procedureCode: z.string().min(1) })).max(40).optional(),
  answers: z
    .object({
      checkoutMorning: z.enum(["place", "skip"]).optional(),
      addAsPaid: z.enum(["paid", "skip"]).optional(),
      holes: z.enum(["continue", "fresh"]).optional(),
    })
    .optional(),
  bathLayout: z.enum(["continue", "fresh"]).optional(),
  startOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startHm: z.string().regex(/^\d{1,2}:(00|30)$/).optional(),
  seatOrderIds: z.array(z.string().min(1)).max(40).optional(),
});