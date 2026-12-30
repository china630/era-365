import type { PrintJobStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import type { FnbPermissionSession } from "@/lib/auth/permission-check";
import { renderKitchenEscpos } from "@/lib/escpos/render-kitchen";
import { renderPrecheckEscpos } from "@/lib/escpos/render-precheck";
import { mergeRelayPayload } from "@/lib/relay-print-payload";
import { buildKitchenRenderV1, buildPrecheckRenderV1 } from "@/lib/kitchen-render-v1";
import { resolveKitchenPrintLocale } from "@/lib/kitchen-print-locale";

const KITCHEN_TYPES = new Set(["KITCHEN_TICKET", "BAR_TICKET", "KITCHEN_CANCEL", "KITCHEN_MOVE"]);

export async function listPrintJobsForSession(input: {
  organizationId: string;
  outletId: string | null;
  session: FnbPermissionSession | null;
  waiterStaffRosterId?: string | null;
  status?: PrintJobStatus;
  type?: string;
  unprintedOnly?: boolean;
}) {
  const perms = new Set(input.session?.permissions ?? []);
  const isManager = perms.has(PERMISSIONS.SCREEN_SALES) || perms.has(PERMISSIONS.SCREEN_ADMIN_SETTINGS);
  const isKitchen = perms.has(PERMISSIONS.SCREEN_KDS);
  const isWaiter = perms.has(PERMISSIONS.SCREEN_WAITER_KITCHEN) || perms.has(PERMISSIONS.TICKETS_LINES);

  const statusFilter: PrintJobStatus | { in: PrintJobStatus[] } | undefined =
    input.unprintedOnly
      ? { in: ["QUEUED", "FAILED", "PRINTING"] }
      : input.status
        ? input.status
        : undefined;

  const ticketFilter: Prisma.PrintJobWhereInput["ticket"] = input.outletId
    ? { is: { outletId: input.outletId } }
    : undefined;

  let waiterTicketFilter: Prisma.PrintJobWhereInput | undefined;
  if (isWaiter && !isManager && input.waiterStaffRosterId) {
    waiterTicketFilter = {
      ticket: { is: { waiterStaffRosterId: input.waiterStaffRosterId } },
    };
  }

  const jobs = await prisma.printJob.findMany({
    where: {
      organizationId: input.organizationId,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(input.type ? { type: input.type } : {}),
      ...(ticketFilter ? { ticket: ticketFilter } : {}),
      ...(waiterTicketFilter ?? {}),
    },
    include: {
      ticket: { include: { table: true, outlet: true } },
      printer: true,
    },
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return jobs.filter((job) => {
    if (isManager) return true;
    if (isKitchen) return KITCHEN_TYPES.has(job.type) || job.type === "PRECHECK";
    if (isWaiter) {
      if (!KITCHEN_TYPES.has(job.type)) return false;
      return true;
    }
    if (perms.has(PERMISSIONS.TICKETS_LINES)) {
      return KITCHEN_TYPES.has(job.type);
    }
    return false;
  });
}

export type { Permission };

function originalLineIds(payload: unknown): string[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const row = payload as Record<string, unknown>;
  if (Array.isArray(row.lineIds)) {
    return row.lineIds.filter((id): id is string => typeof id === "string");
  }
  if (Array.isArray(row.lines)) {
    return row.lines
      .map((line) => (line && typeof line === "object" ? (line as { lineId?: unknown }).lineId : null))
      .filter((id): id is string => typeof id === "string");
  }
  return [];
}

export async function copyPrintJob(organizationId: string, jobId: string) {
  const existing = await prisma.printJob.findFirst({
    where: { id: jobId, organizationId },
    include: {
      ticket: {
        include: {
          table: true,
          outlet: true,
          lines: { include: { modifiers: true, menuItem: { select: { station: true } } } },
        },
      },
    },
  });
  if (!existing || !existing.ticket) return null;
  const printer = existing.fnbPrinterId
    ? await prisma.fnbPrinter.findFirst({ where: { id: existing.fnbPrinterId, organizationId } })
    : null;
  const locale = await resolveKitchenPrintLocale(organizationId, existing.ticket.outletId);
  const sourcePayload =
    existing.payload && typeof existing.payload === "object" && !Array.isArray(existing.payload)
      ? (existing.payload as Record<string, unknown>)
      : {};
  const wantedIds = originalLineIds(sourcePayload);
  let payloadB64: string | null = null;
  let kitchenRenderV1: ReturnType<typeof buildKitchenRenderV1> | undefined;
  let precheckRenderV1: ReturnType<typeof buildPrecheckRenderV1> | undefined;
  if (existing.type === "PRECHECK") {
    const lines = existing.ticket.lines
      .filter((l) => l.kitchenStatus !== "VOID")
      .map((l) => ({
        qty: l.qty,
        name: l.description,
        amountAzn: Math.round(Number(l.unitPriceAzn) * l.qty * 100) / 100,
      }));
    precheckRenderV1 = buildPrecheckRenderV1({
      tableCode: existing.ticket.table?.code ?? null,
      waiter: existing.ticket.waiterLabel,
      guests: existing.ticket.covers,
      lines,
      totalAzn: Number(existing.ticket.totalAzn),
      reprint: true,
      copy: true,
      widthMm: printer?.widthMm ?? 80,
      codePage: printer?.codePage ?? "CP857",
      locale,
    });
    payloadB64 = renderPrecheckEscpos({
      tableCode: existing.ticket.table?.code ?? null,
      waiter: existing.ticket.waiterLabel,
      guests: existing.ticket.covers,
      lines,
      totalAzn: Number(existing.ticket.totalAzn),
      reprint: true,
      copy: true,
      widthMm: printer?.widthMm ?? 80,
      codePage: printer?.codePage ?? "CP857",
    }).toString("base64");
  } else if (KITCHEN_TYPES.has(existing.type)) {
    if (wantedIds.length === 0) return null;
    const firedLines = existing.ticket.lines.filter((l) => wantedIds.includes(l.id));
    if (firedLines.length === 0) return null;
    const renderInput = {
      tableCode: existing.ticket.table?.code ?? null,
      waiter: existing.ticket.waiterLabel,
      guests: existing.ticket.covers,
      station: firedLines[0]?.menuItem?.station ?? "MAIN",
      course: firedLines[0]?.courseNumber ?? 0,
      void: existing.type === "KITCHEN_CANCEL",
      reprint: true,
      copy: true,
      lines: firedLines,
      widthMm: printer?.widthMm ?? 80,
      codePage: printer?.codePage ?? "CP857",
    };
    kitchenRenderV1 = buildKitchenRenderV1({ ...renderInput, locale });
    payloadB64 = renderKitchenEscpos(renderInput).toString("base64");
  }
  const meta = {
    ...sourcePayload,
    copy: true,
    locale,
    ...(wantedIds.length > 0 ? { lineIds: wantedIds } : {}),
  };
  const hasRelay = Boolean(
    existing.fnbPrinterId &&
      existing.relayDeviceId &&
      (payloadB64 || kitchenRenderV1 || precheckRenderV1),
  );
  const created = await prisma.printJob.create({
    data: {
      organizationId,
      ticketId: existing.ticketId,
      type: existing.type,
      payload:
        existing.fnbPrinterId && (payloadB64 || kitchenRenderV1 || precheckRenderV1)
          ? (mergeRelayPayload(meta, payloadB64 ?? "", existing.fnbPrinterId, {
              kitchenRenderV1,
              precheckRenderV1,
            }) as Prisma.InputJsonValue)
          : (meta as Prisma.InputJsonValue),
      printerId: existing.printerId,
      fnbPrinterId: existing.fnbPrinterId,
      relayDeviceId: hasRelay ? existing.relayDeviceId : null,
      status: hasRelay ? "QUEUED" : "FAILED",
      relayStatus: hasRelay ? "PENDING" : null,
      lastError: hasRelay ? null : "Printer relay not configured",
      attempts: 0,
    },
    include: {
      ticket: { include: { table: true, outlet: true } },
      printer: true,
    },
  });
  return prisma.printJob.update({
    where: { id: created.id },
    data: { clientPrintJobId: created.id },
    include: {
      ticket: { include: { table: true, outlet: true } },
      printer: true,
    },
  });
}

export async function redirectPrintJob(
  organizationId: string,
  jobId: string,
  fnbPrinterId: string,
  jobOutletId?: string | null,
) {
  const printer = await prisma.fnbPrinter.findFirst({
    where: { id: fnbPrinterId, organizationId },
  });
  if (!printer) return { error: "PRINTER_NOT_FOUND" as const };
  if (jobOutletId && printer.outletId !== jobOutletId) {
    return { error: "OUTLET_MISMATCH" as const };
  }
  const existing = await prisma.printJob.findFirst({
    where: { id: jobId, organizationId },
  });
  if (!existing) return { error: "NOT_FOUND" as const };
  const payload =
    existing.payload && typeof existing.payload === "object" && !Array.isArray(existing.payload)
      ? { ...(existing.payload as Record<string, unknown>), printerId: printer.id }
      : { printerId: printer.id };
  const hasRelay = Boolean(printer.printRelayDeviceId);
  const job = await prisma.printJob.update({
    where: { id: existing.id },
    data: {
      fnbPrinterId: printer.id,
      printerId: null,
      relayDeviceId: hasRelay ? printer.printRelayDeviceId : null,
      relayStatus: hasRelay ? "PENDING" : null,
      status: hasRelay ? "QUEUED" : "FAILED",
      lastError: hasRelay ? null : "Printer relay not configured",
      payload,
    },
    include: {
      ticket: { include: { table: true, outlet: true } },
      printer: true,
    },
  });
  return { job };
}
