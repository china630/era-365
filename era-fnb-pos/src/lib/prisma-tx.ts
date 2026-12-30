import type { SatelliteTransactionClient } from "@era/satellite-kit/tenancy";
import { prisma } from "@/lib/prisma";

/** Interactive transaction client (pass through approve+execute; no nested `$transaction`). */
export type PrismaTx = SatelliteTransactionClient;

export type TicketTotalsDb = Pick<typeof prisma, "ticket" | "ticketLine" | "posTable">;
export type LineOpReasonDb = Pick<typeof prisma, "lineOpReason">;
export type LineOpTx = Pick<typeof prisma, "ticketLine" | "ticketLineModifier">;
export type TicketCloseTx = Pick<typeof prisma, "ticket" | "ticketLine" | "posTable">;