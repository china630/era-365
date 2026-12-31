import type { KitchenDeliveryMode, Prisma } from "@prisma/client";
import { assertTenantRawOrganizationId } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { abandonClientOp, completeClientOp, beginClientOp } from "@/lib/client-op";
import { deliveryModeUsesPrint, deliveryModeUsesScreen } from "@/lib/kitchen-delivery-mode.pure";
import { resolveOutletKitchenDeliveryMode } from "@/lib/kitchen-delivery-mode";
import { routeKitchenPrintJobs } from "@/lib/kitchen-print-routing";
import { buildKitchenTicketPayload } from "@/lib/kitchen-ticket-payload";
import { renderKitchenEscpos } from "@/lib/escpos/render-kitchen";
import { desktopUsesServerKitchenFire } from "@/lib/kitchen-fire.pure";
import { createRelayJobInTx } from "@/lib/print-job-relay.service";
import { buildKitchenRenderV1 } from "@/lib/kitchen-render-v1";
import { resolveKitchenPrintLocale } from "@/lib/kitchen-print-locale";

export type KitchenFireResult = {
  firedCount: number;
  batchId: string | null;
  deliveryMode: KitchenDeliveryMode;
  printWarnings: string[];
  blocked: boolean;
  code?: string;
};

const TICKET_INCLUDE = {
  outlet: true,
  table: { include: { hall: true } },
  lines: {
    include: {
      menuItem: { select: { station: true, categoryId: true, name: true } },
      modifiers: true,
    },
  },
} as const;

function scheduleEligible(scheduled: Date | null, at: Date) {
  if (!scheduled) return true;
  return scheduled.getTime() <= at.getTime();
}

function lineFilter(
  line: { kitchenStatus: string; courseNumber: number; scheduledFireAt: Date | null },
  course: number | null,
  at: Date,
  input: {
    source: "web" | "desktop";
    desktopFireAll?: boolean;
  },
) {
  if (line.kitchenStatus !== "NEW") return false;
  if (!scheduleEligible(line.scheduledFireAt, at)) return false;
  if (course != null) {
    if (line.courseNumber !== course) return false;
  } else if (input.source === "desktop" && input.desktopFireAll) {
    if (line.courseNumber === 0) return false;
  }
  return true;
}

function derivedFireKey(idem: string, lineIds: string[]): string {
  return `${idem}:${[...lineIds].sort().join(",")}`;
}

async function fireResultFromBatch(
  organizationId: string,
  batchId: string,
  deliveryMode: KitchenDeliveryMode,
): Promise<KitchenFireResult> {
  const firedCount = await prisma.ticketLine.count({
    where: { organizationId, kitchenFireBatchId: batchId },
  });
  return {
    firedCount,
    batchId,
    deliveryMode,
    printWarnings: [],
    blocked: false,
  };
}

function isBlockedFireResult(result: KitchenFireResult): boolean {
  return result.blocked === true;
}

async function finishFireClientOp(
  organizationId: string,
  clientOpId: string | undefined,
  endpoint: string,
  result: KitchenFireResult,
): Promise<void> {
  if (!clientOpId?.trim()) return;
  if (isBlockedFireResult(result)) {
    await abandonClientOp(organizationId, clientOpId);
  } else {
    await completeClientOp(organizationId, clientOpId, endpoint, result);
  }
}

async function findFireBatch(organizationId: string, idem: string, lineIds: string[]) {
  const derived = lineIds.length > 0 ? derivedFireKey(idem, lineIds) : null;
  return prisma.kitchenFireBatch.findFirst({
    where: {
      organizationId,
      OR: [
        { idempotencyKey: idem },
        ...(derived ? [{ idempotencyKey: derived }] : []),
        { idempotencyKey: { startsWith: `${idem}:` } },
      ],
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function executeKitchenFire(input: {
  organizationId: string;
  ticketId: string;
  courseNumber?: number;
  desktopFireAll?: boolean;
  fireAt?: Date;
  idempotencyKey?: string;
  deviceId?: string | null;
  source: "web" | "desktop";
  serverOwnedKitchenPrint?: boolean;
}): Promise<KitchenFireResult> {
  const at = input.fireAt ?? new Date();
  const idem = input.idempotencyKey?.trim();
  const endpoint = `kitchen.fire.${input.source}`;
  const legacyDesktop =
    input.source === "desktop" && !(input.serverOwnedKitchenPrint ?? false);

  const ticket = await prisma.ticket.findFirst({
    where: { id: input.ticketId, organizationId: input.organizationId },
    include: TICKET_INCLUDE,
  });
  if (!ticket || !["OPEN", "HELD"].includes(ticket.status)) {
    const fail: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode: "UNSET",
      printWarnings: [],
      blocked: true,
      code: "TICKET_NOT_OPEN",
    };
    if (idem) await finishFireClientOp(input.organizationId, idem, endpoint, fail);
    return fail;
  }

  const course = input.courseNumber && input.courseNumber > 0 ? input.courseNumber : null;
  const previewLines = ticket.lines.filter((line) =>
    lineFilter(line, course, at, {
      source: input.source,
      desktopFireAll: input.desktopFireAll,
    }),
  );
  const previewIds = previewLines.map((l) => l.id);
  const effectiveIdem = idem && previewIds.length > 0 ? derivedFireKey(idem, previewIds) : idem;

  if (idem) {
    const batchHit = await findFireBatch(input.organizationId, idem, previewIds);
    if (batchHit && previewIds.length === 0) {
      return fireResultFromBatch(input.organizationId, batchHit.id, batchHit.deliveryMode);
    }
    if (batchHit && previewIds.length > 0) {
      const sameSet = await prisma.ticketLine.count({
        where: {
          organizationId: input.organizationId,
          kitchenFireBatchId: batchHit.id,
          id: { in: previewIds },
        },
      });
      if (sameSet === previewIds.length) {
        return fireResultFromBatch(input.organizationId, batchHit.id, batchHit.deliveryMode);
      }
    }
    const begun = await beginClientOp<KitchenFireResult>(
      input.organizationId,
      effectiveIdem ?? idem,
      endpoint,
    );
    if (begun.duplicate) {
      const cached = begun.response;
      if (isBlockedFireResult(cached)) {
        await abandonClientOp(input.organizationId, effectiveIdem ?? idem);
      } else {
        return cached;
      }
    }
  }

  const deliveryMode = await resolveOutletKitchenDeliveryMode({
    organizationId: input.organizationId,
    outletId: ticket.outletId,
    capTill: ticket.outlet.capTill,
    stored: ticket.outlet.kitchenDeliveryMode,
  });

  if (!legacyDesktop && deliveryMode === "UNSET") {
    const fail: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode,
      printWarnings: ["kitchen_delivery_unset"],
      blocked: true,
      code: "KITCHEN_DELIVERY_UNSET",
    };
    if (effectiveIdem) await finishFireClientOp(input.organizationId, effectiveIdem, endpoint, fail);
    return fail;
  }

  const shouldCreateServerPrint =
    deliveryModeUsesPrint(deliveryMode) && !legacyDesktop;
  const locale = shouldCreateServerPrint
    ? await resolveKitchenPrintLocale(input.organizationId, ticket.outletId)
    : "az";

  type FireTicket = NonNullable<typeof ticket>;
  const txResult = await prisma.$transaction(async (tx) => {
    const orgId = assertTenantRawOrganizationId(input.organizationId);
    await tx.$executeRaw`SELECT id FROM tickets WHERE id = ${ticket.id} AND organization_id = ${orgId} FOR UPDATE`;

    const locked = (await tx.ticket.findFirst({
      where: { id: ticket.id, organizationId: input.organizationId },
      include: TICKET_INCLUDE,
    })) as FireTicket | null;
    if (!locked) {
      return { kind: "empty" as const, deliveryMode };
    }

    const freshLines = locked.lines.filter((line) =>
      lineFilter(line, course, at, {
        source: input.source,
        desktopFireAll: input.desktopFireAll,
      }),
    );

    if (freshLines.length === 0) {
      return { kind: "empty" as const, deliveryMode };
    }

    const { routes, missingPrinter } = await routeKitchenPrintJobs({
      organizationId: input.organizationId,
      outletId: locked.outletId,
      ticketId: locked.id,
      tableId: locked.tableId,
      hallId: locked.table?.hallId ?? null,
      deviceId: input.deviceId ?? locked.deviceId,
      lines: freshLines,
    });

    if (!legacyDesktop && deliveryMode === "PRINT" && (missingPrinter || routes.length === 0)) {
      return { kind: "blocked" as const, deliveryMode, code: "KITCHEN_PRINTER_REQUIRED" };
    }

    const batchKey =
      idem && freshLines.length > 0 ? derivedFireKey(idem, freshLines.map((l) => l.id)) : idem || null;

    const batch = await tx.kitchenFireBatch.create({
      data: {
        organizationId: input.organizationId,
        ticketId: locked.id,
        courseNumber: course,
        deliveryMode,
        idempotencyKey: batchKey,
      },
    });

    const update = await tx.ticketLine.updateMany({
      where: {
        id: { in: freshLines.map((l) => l.id) },
        kitchenStatus: "NEW",
      },
      data: {
        kitchenStatus: "FIRED",
        firedAt: at,
        kitchenFireBatchId: batch.id,
        kitchenOriginOutletId: locked.outletId,
      },
    });

    if (update.count === 0) {
      return { kind: "empty" as const, deliveryMode };
    }

    const printedLines = (await tx.ticketLine.findMany({
      where: {
        organizationId: input.organizationId,
        kitchenFireBatchId: batch.id,
      },
      include: {
        menuItem: {
          select: {
            station: true,
            categoryId: true,
            name: true,
            recipeSku: true,
            plu: true,
          },
        },
        modifiers: true,
      },
    })) as FireTicket["lines"];

    const { upsertStockWriteOffForLines } = await import(
      "@/lib/stock-write-off/stock-write-off-queue.service"
    );
    await upsertStockWriteOffForLines(
      input.organizationId,
      locked.id,
      locked.outletId,
      printedLines as Parameters<typeof upsertStockWriteOffForLines>[3],
      tx,
    );

    const printers = (
      shouldCreateServerPrint
        ? await tx.fnbPrinter.findMany({
            where: { organizationId: input.organizationId, outletId: locked.outletId },
          })
        : []
    ) as Array<{ id: string; widthMm: number; codePage: string }>;

    type FnbPrinterRow = (typeof printers)[number];

    if (shouldCreateServerPrint) {
      const printedIds = new Set(printedLines.map((l) => l.id));
      const printLines = freshLines.filter((l) => printedIds.has(l.id));
      const routedIds = new Set(routes.flatMap((r) => r.lineIds));
      for (const route of routes) {
        const routedLines = printLines.filter((l) => route.lineIds.includes(l.id));
        if (routedLines.length === 0) continue;
        const printer: FnbPrinterRow | undefined = printers.find(
          (p: FnbPrinterRow) => p.id === route.fnbPrinterId,
        );
        const station = routedLines[0]?.menuItem?.station ?? "MAIN";
        const renderInput = {
          tableCode: locked.table?.code ?? null,
          waiter: locked.waiterLabel,
          guests: locked.covers,
          station,
          course: course ?? 0,
          void: false,
          reprint: false,
          copy: false,
          lines: routedLines,
          widthMm: printer?.widthMm ?? 80,
          codePage: printer?.codePage ?? "CP857",
        };
        const bytes = renderKitchenEscpos(renderInput);
        const kitchenRenderV1 = buildKitchenRenderV1({
          ...renderInput,
          copies: route.copies,
          locale,
        });
        const meta = buildKitchenTicketPayload({
          batchId: batch.id,
          deliveryMode,
          source: input.source,
          ticket: locked,
          lines: routedLines,
          copy: false,
          locale,
        });
        await createRelayJobInTx(tx, {
          organizationId: input.organizationId,
          ticketId: locked.id,
          type: route.documentType,
          meta: { ...meta, lineIds: routedLines.map((l) => l.id) },
          payloadB64: bytes.toString("base64"),
          printerId: route.fnbPrinterId,
          fnbPrinterId: route.fnbPrinterId,
          relayDeviceId: route.relayDeviceId,
          clientOpId: idem ? `${idem}:${route.documentType}:${route.fnbPrinterId}` : null,
          kitchenRenderV1,
        });
      }
      const unrouted = printLines.filter((l) => !routedIds.has(l.id));
      if (unrouted.length > 0 && (deliveryMode === "BOTH" || deliveryMode === "PRINT")) {
        await tx.printJob.create({
          data: {
            organizationId: input.organizationId,
            ticketId: locked.id,
            type: "KITCHEN_TICKET",
            status: "FAILED",
            lastError: "Printer not configured",
            payload: {
              batchId: batch.id,
              lineIds: unrouted.map((l) => l.id),
            } as Prisma.InputJsonValue,
          },
        });
      }
    }

    return {
      kind: "ok" as const,
      batch,
      deliveryMode,
      firedCount: update.count,
      missingPrinter,
    };
  });

  if (txResult.kind === "blocked") {
    const fail: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode: txResult.deliveryMode,
      printWarnings: ["kitchen_printer_missing"],
      blocked: true,
      code: txResult.code,
    };
    if (effectiveIdem) await finishFireClientOp(input.organizationId, effectiveIdem, endpoint, fail);
    return fail;
  }

  if (txResult.kind === "empty") {
    const empty: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode: txResult.deliveryMode,
      printWarnings: [],
      blocked: false,
    };
    if (effectiveIdem) await finishFireClientOp(input.organizationId, effectiveIdem, endpoint, empty);
    return empty;
  }

  const printWarnings: string[] = [];
  if (txResult.missingPrinter && txResult.deliveryMode === "BOTH") {
    printWarnings.push("kitchen_printer_partial");
  }

  const ok: KitchenFireResult = {
    firedCount: txResult.firedCount,
    batchId: txResult.batch.id,
    deliveryMode: txResult.deliveryMode,
    printWarnings,
    blocked: false,
  };
  if (effectiveIdem) await finishFireClientOp(input.organizationId, effectiveIdem, endpoint, ok);
  return ok;
}

export { desktopUsesServerKitchenFire, deliveryModeUsesScreen };
