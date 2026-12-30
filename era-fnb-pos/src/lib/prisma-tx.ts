import { prisma } from "@/lib/prisma";

export type TicketTotalsDb = Pick<typeof prisma, "ticket" | "ticketLine" | "posTable">;
export type LineOpReasonDb = Pick<typeof prisma, "lineOpReason">;
export type LineOpTx = Pick<typeof prisma, "ticketLine" | "ticketLineModifier">;
export type TicketCloseTx = Pick<typeof prisma, "ticket" | "ticketLine" | "posTable">;