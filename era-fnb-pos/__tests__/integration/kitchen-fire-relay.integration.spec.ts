/**
 * Postgres: kitchen fire creates relay-printable PrintJob (kitchenRenderV1).
 */
import { randomUUID } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { executeKitchenFire } from "@/lib/kitchen-fire.service";
import {
  applyRelayPrintAck,
  claimQueuedRelayPrintJobs,
  expireStaleRelayPrintJobs,
  MAX_RELAY_AUTO_RETRY,
  PRINT_ERROR_OUTCOME_UNKNOWN,
  PRINT_ERROR_PRINTER_UNREACHABLE,
  requeuePrintJobForRelay,
  runScheduledAutoRetries,
} from "@/lib/print-job-relay.service";
import { payloadIsRelayPrintable } from "@/lib/kitchen-render-v1";
import {
  createTicketWithLines,
  splitLinesToNewTicket,
  createRoomServiceTicket,
} from "@/lib/ticket.service";
import { createTicketForReservation } from "@/lib/fnb-reservation.service";

async function seedOutletPrinter(organizationId: string) {
  const outlet = await prisma.outlet.create({
    data: {
      organizationId,
      code: "INT",
      name: "Integration Outlet",
      kitchenDeliveryMode: "PRINT",
      capTill: true,
    },
  });
  const hall = await prisma.posHall.create({
    data: { organizationId, outletId: outlet.id, name: "Hall" },
  });
  const relayDevice = await prisma.fnbDesktopDevice.create({
    data: {
      organizationId,
      outletId: outlet.id,
      installId: `install-${randomUUID()}`,
      name: "relay-test",
      status: "ACTIVE",
      appVersion: "0.2.0",
    },
  });
  const printer = await prisma.fnbPrinter.create({
    data: {
      organizationId,
      outletId: outlet.id,
      name: "Kitchen Test",
      kind: "NETWORK",
      active: true,
      printRelayDeviceId: relayDevice.id,
      widthMm: 80,
      codePage: "CP857",
    },
  });
  const table = await prisma.posTable.create({
    data: {
      organizationId,
      outletId: outlet.id,
      hallId: hall.id,
      code: `T-${Date.now()}-${randomUUID().slice(0, 6)}`,
      name: "Table",
    },
  });
  return { outlet, hall, relayDevice, printer, table };
}

describe("kitchen fire relay integration", () => {
  it("creates a print job with kitchenRenderV1 and clientPrintJobId", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
      const { outlet, relayDevice, printer, table } = await seedOutletPrinter(organizationId);
      const ticket = await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          tableId: table.id,
          covers: 2,
          waiterLabel: "Əli",
          subtotalAzn: 10,
          totalAzn: 10,
          lines: {
            create: {
              organizationId,
              description: "Şorba ə Салат",
              qty: 1,
              unitPriceAzn: 10,
              kitchenStatus: "NEW",
              courseNumber: 1,
            },
          },
        },
        include: { lines: true },
      });

      const idem = `fire:${ticket.id}:all`;
      const fire = await executeKitchenFire({
        organizationId,
        ticketId: ticket.id,
        idempotencyKey: idem,
        source: "web",
      });
      expect(fire.blocked).toBe(false);
      expect(fire.firedCount).toBe(1);

      const job = await prisma.printJob.findFirst({
        where: { organizationId, ticketId: ticket.id },
        orderBy: { createdAt: "desc" },
      });
      expect(job).toBeTruthy();
      expect(job?.clientPrintJobId).toBe(job?.id);
      expect(job?.relayDeviceId).toBe(relayDevice.id);
      expect(job?.fnbPrinterId).toBe(printer.id);
      const payload = job?.payload as Record<string, unknown>;
      expect(payload?.printerId).toBe(printer.id);
      const render = payload?.kitchenRenderV1 as Record<string, unknown>;
      expect(render).toBeTruthy();
      expect(JSON.stringify(render)).toContain("ə");
      expect(JSON.stringify(render)).toContain("Салат");
      expect(render.locale).toBe("az");
      expect(render.copies).toBe(1);

      const replay = await executeKitchenFire({
        organizationId,
        ticketId: ticket.id,
        idempotencyKey: idem,
        source: "web",
      });
      expect(replay.firedCount).toBe(1);
      const jobCount = await prisma.printJob.count({
        where: {
          organizationId,
          ticketId: ticket.id,
          type: { in: ["KITCHEN_TICKET", "BAR_TICKET"] },
        },
      });
      expect(jobCount).toBe(1);
    });
  });

  it("does not redeliver PRINTING jobs and times out unknown outcomes", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
      const { outlet, relayDevice, printer, table } = await seedOutletPrinter(organizationId);
      const ticket = await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          tableId: table.id,
          covers: 1,
          subtotalAzn: 5,
          totalAzn: 5,
        },
      });
      const job = await prisma.printJob.create({
        data: {
          organizationId,
          ticketId: ticket.id,
          type: "KITCHEN_TICKET",
          status: "QUEUED",
          relayStatus: "PENDING",
          fnbPrinterId: printer.id,
          relayDeviceId: relayDevice.id,
          payload: {
            printerId: printer.id,
            payloadB64: "QQ==",
            kitchenRenderV1: { tableCode: "01", lines: [] },
            source: "web",
          },
        },
      });
      await prisma.printJob.update({
        where: { id: job.id },
        data: { clientPrintJobId: job.id },
      });

      const first = await claimQueuedRelayPrintJobs(organizationId, relayDevice.id);
      expect(first.map((j) => j.id)).toContain(job.id);
      const handed = await prisma.printJob.findFirst({ where: { id: job.id } });
      expect(handed?.status).toBe("PRINTING");
      expect(handed?.relayStatus).toBe("DELIVERED");
      const second = await claimQueuedRelayPrintJobs(organizationId, relayDevice.id);
      expect(second.map((j) => j.id)).not.toContain(job.id);

      await prisma.printJob.update({
        where: { id: job.id },
        data: { updatedAt: new Date(Date.now() - 6 * 60 * 1000) },
      });
      await expireStaleRelayPrintJobs(organizationId, relayDevice.id);
      const timedOut = await prisma.printJob.findFirst({ where: { id: job.id } });
      expect(timedOut?.status).toBe("FAILED");
      expect(timedOut?.lastError).toBe("print_outcome_unknown");

      const printing = await prisma.printJob.create({
        data: {
          organizationId,
          ticketId: ticket.id,
          type: "KITCHEN_TICKET",
          status: "PRINTING",
          relayStatus: "DELIVERED",
          fnbPrinterId: printer.id,
          relayDeviceId: relayDevice.id,
          payload: { printerId: printer.id, payloadB64: "QQ==" },
        },
      });
      const refused = await requeuePrintJobForRelay(organizationId, printing.id);
      expect(refused && "error" in refused && refused.error).toBe("PRINTING");
    });
  });

  it("concurrent fire prints each line once", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
      const { outlet, table } = await seedOutletPrinter(organizationId);
      const ticket = await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          tableId: table.id,
          covers: 2,
          subtotalAzn: 20,
          totalAzn: 20,
          lines: {
            create: [
              {
                organizationId,
                description: "Course 1",
                qty: 1,
                unitPriceAzn: 10,
                kitchenStatus: "NEW",
                courseNumber: 1,
              },
              {
                organizationId,
                description: "Course 2",
                qty: 1,
                unitPriceAzn: 10,
                kitchenStatus: "NEW",
                courseNumber: 2,
              },
            ],
          },
        },
      });
      const [all, course] = await Promise.all([
        executeKitchenFire({
          organizationId,
          ticketId: ticket.id,
          idempotencyKey: `fire:${ticket.id}:all`,
          source: "web",
        }),
        executeKitchenFire({
          organizationId,
          ticketId: ticket.id,
          courseNumber: 1,
          idempotencyKey: `fire:${ticket.id}:c1`,
          source: "web",
        }),
      ]);
      expect(all.blocked || course.blocked).toBe(false);
      const lines = await prisma.ticketLine.findMany({ where: { ticketId: ticket.id } });
      expect(lines.every((l) => l.kitchenStatus === "FIRED")).toBe(true);
      const jobs = await prisma.printJob.findMany({
        where: { organizationId, ticketId: ticket.id, type: { in: ["KITCHEN_TICKET", "BAR_TICKET"] } },
      });
      const printedLineIds = jobs.flatMap((job) => {
        const payload = job.payload as { lineIds?: string[] };
        return payload.lineIds ?? [];
      });
      expect(new Set(printedLineIds).size).toBe(printedLineIds.length);
      expect(printedLineIds.length).toBe(2);
    });
  });

  it("sets waiterStaffRosterId on create split room-service and reservation", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
      const rosterId = `roster-${randomUUID()}`;
      const { outlet, table } = await seedOutletPrinter(organizationId);
      const created = await createTicketWithLines({
        organizationId,
        outletId: outlet.id,
        tableId: table.id,
        covers: 2,
        waiterStaffRosterId: rosterId,
        subtotalAzn: 20,
        lines: [
          { description: "A", qty: 1, unitPriceAzn: 10 },
          { description: "B", qty: 1, unitPriceAzn: 10 },
        ],
      });
      expect(created.waiterStaffRosterId).toBe(rosterId);

      const split = await splitLinesToNewTicket(
        created,
        [created.lines[0]!.id],
        organizationId,
        "Waiter",
      );
      expect(split.waiterStaffRosterId).toBe(rosterId);

      const room = await createRoomServiceTicket(
        organizationId,
        outlet.id,
        "Guest",
        "Waiter",
        [{ description: "Soup", qty: 1, unitPriceAzn: 5 }],
        5,
        rosterId,
      );
      expect(room.waiterStaffRosterId).toBe(rosterId);

      const reserved = await createTicketForReservation({
        organizationId,
        outletId: outlet.id,
        tableId: table.id,
        covers: 2,
        guestName: "Guest",
        openedByName: "Waiter",
        waiterStaffRosterId: rosterId,
      });
      expect(reserved.waiterStaffRosterId).toBe(rosterId);
    });
  });

  it("honours print route copies and outlet print locale", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
      const { outlet, printer, table } = await seedOutletPrinter(organizationId);
      await prisma.fnbPrintRoute.create({
        data: {
          organizationId,
          outletId: outlet.id,
          documentType: "KITCHEN_TICKET",
          station: "MAIN",
          printerId: printer.id,
          copies: 2,
        },
      });
      await prisma.fnbSetting.create({
        data: {
          organizationId,
          outletId: outlet.id,
          key: "print.locale",
          valueJson: "ru",
        },
      });
      const ticket = await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          tableId: table.id,
          covers: 1,
          subtotalAzn: 8,
          totalAzn: 8,
          lines: {
            create: {
              organizationId,
              description: "Çay",
              qty: 1,
              unitPriceAzn: 8,
              kitchenStatus: "NEW",
            },
          },
        },
      });
      const fire = await executeKitchenFire({
        organizationId,
        ticketId: ticket.id,
        source: "web",
      });
      expect(fire.firedCount).toBe(1);
      const job = await prisma.printJob.findFirst({
        where: { organizationId, ticketId: ticket.id },
      });
      const render = (job?.payload as { kitchenRenderV1?: { copies?: number; locale?: string } })
        ?.kitchenRenderV1;
      expect(render?.copies).toBe(2);
      expect(render?.locale).toBe("ru");
    });
  });

  it("does not replay a blocked stable fire key after outlet is configured", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
      const { outlet, relayDevice, printer, table } = await seedOutletPrinter(organizationId);
      await prisma.outlet.update({
        where: { id: outlet.id },
        data: { kitchenDeliveryMode: "PRINT" },
      });
      await prisma.fnbPrinter.update({
        where: { id: printer.id },
        data: { active: false },
      });
      const ticket = await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          tableId: table.id,
          covers: 1,
          subtotalAzn: 5,
          totalAzn: 5,
          lines: {
            create: {
              organizationId,
              description: "Soup",
              qty: 1,
              unitPriceAzn: 5,
              kitchenStatus: "NEW",
            },
          },
        },
        include: { lines: true },
      });
      const idem = `fire:${ticket.id}:all`;
      const blocked = await executeKitchenFire({
        organizationId,
        ticketId: ticket.id,
        idempotencyKey: idem,
        source: "web",
      });
      expect(blocked.blocked).toBe(true);
      expect(blocked.code).toBe("KITCHEN_PRINTER_REQUIRED");
      const lineBefore = await prisma.ticketLine.findFirst({ where: { ticketId: ticket.id } });
      expect(lineBefore?.kitchenStatus).toBe("NEW");

      await prisma.fnbPrinter.update({
        where: { id: printer.id },
        data: { active: true },
      });
      const retry = await executeKitchenFire({
        organizationId,
        ticketId: ticket.id,
        idempotencyKey: idem,
        source: "web",
      });
      expect(retry.blocked).toBe(false);
      expect(retry.firedCount).toBe(1);
      const lineAfter = await prisma.ticketLine.findFirst({ where: { ticketId: ticket.id } });
      expect(lineAfter?.kitchenStatus).toBe("FIRED");
      const jobs = await prisma.printJob.count({
        where: { organizationId, ticketId: ticket.id, fnbPrinterId: printer.id },
      });
      expect(jobs).toBeGreaterThanOrEqual(1);
      expect(printer.printRelayDeviceId).toBe(relayDevice.id);
    });
  });

  it("§23.3.8 auto-retry: only scheduled printer_unreachable, capped, no dup claim", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
      const { relayDevice, printer, table, outlet } = await seedOutletPrinter(organizationId);
      const ticket = await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          tableId: table.id,
          covers: 1,
          subtotalAzn: 1,
          totalAzn: 1,
        },
      });
      const payload = {
        printerId: printer.id,
        kitchenRenderV1: {
          tableCode: "01",
          waiter: "Ali",
          guests: 1,
          station: "MAIN",
          widthMm: 80,
          codePage: "CP857",
          locale: "az",
          lines: [{ qty: 1, description: "Soup" }],
        },
      };
      const configFailed = await prisma.printJob.create({
        data: {
          organizationId,
          ticketId: ticket.id,
          type: "KITCHEN_TICKET",
          status: "FAILED",
          lastError: "Printer relay not configured",
          fnbPrinterId: printer.id,
          relayDeviceId: relayDevice.id,
          payload,
        },
      });
      const oldFailed = await prisma.printJob.create({
        data: {
          organizationId,
          ticketId: ticket.id,
          type: "KITCHEN_TICKET",
          status: "FAILED",
          lastError: PRINT_ERROR_PRINTER_UNREACHABLE,
          fnbPrinterId: printer.id,
          relayDeviceId: relayDevice.id,
          nextAutoRetryAt: null,
          payload,
        },
      });
      const retryable = await prisma.printJob.create({
        data: {
          organizationId,
          ticketId: ticket.id,
          type: "KITCHEN_TICKET",
          status: "FAILED",
          lastError: PRINT_ERROR_PRINTER_UNREACHABLE,
          fnbPrinterId: printer.id,
          relayDeviceId: relayDevice.id,
          autoRetryCount: 0,
          nextAutoRetryAt: new Date(Date.now() - 60_000),
          clientPrintJobId: `retry-${randomUUID()}`,
          payload,
        },
      });
      await runScheduledAutoRetries(organizationId, relayDevice.id);
      expect((await prisma.printJob.findUnique({ where: { id: configFailed.id } }))?.status).toBe(
        "FAILED",
      );
      expect((await prisma.printJob.findUnique({ where: { id: oldFailed.id } }))?.status).toBe(
        "FAILED",
      );
      const requeued = await prisma.printJob.findUnique({ where: { id: retryable.id } });
      expect(requeued?.status).toBe("QUEUED");
      expect(requeued?.relayStatus).toBe("PENDING");
      expect(requeued?.autoRetryCount).toBe(1);

      const claimed = await claimQueuedRelayPrintJobs(organizationId, relayDevice.id);
      expect(claimed.some((j) => j.id === retryable.id)).toBe(true);
      const claimedAgain = await claimQueuedRelayPrintJobs(organizationId, relayDevice.id);
      expect(claimedAgain.some((j) => j.id === retryable.id)).toBe(false);

      const printing = await prisma.printJob.findUnique({ where: { id: retryable.id } });
      await applyRelayPrintAck({
        organizationId,
        clientPrintJobId: retryable.clientPrintJobId!,
        deliverySeq: printing!.relayDeliverySeq,
        outcome: PRINT_ERROR_OUTCOME_UNKNOWN,
      });
      await runScheduledAutoRetries(organizationId, relayDevice.id);
      const unknown = await prisma.printJob.findUnique({ where: { id: retryable.id } });
      expect(unknown?.status).toBe("FAILED");
      expect(unknown?.lastError).toBe(PRINT_ERROR_OUTCOME_UNKNOWN);

      await prisma.printJob.update({
        where: { id: retryable.id },
        data: {
          status: "FAILED",
          lastError: PRINT_ERROR_PRINTER_UNREACHABLE,
          autoRetryCount: MAX_RELAY_AUTO_RETRY,
          nextAutoRetryAt: new Date(Date.now() - 1000),
          relayStatus: null,
        },
      });
      await runScheduledAutoRetries(organizationId, relayDevice.id);
      expect((await prisma.printJob.findUnique({ where: { id: retryable.id } }))?.status).toBe(
        "FAILED",
      );
    });
  });

  it("relayDeliverySeq increases on every claim (initial, auto, manual, auto after manual)", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
      const { relayDevice, printer, table, outlet } = await seedOutletPrinter(organizationId);
      const clientPrintJobId = `seq-${randomUUID()}`;
      const payload = {
        printerId: printer.id,
        kitchenRenderV1: {
          tableCode: "01",
          waiter: "Ali",
          guests: 1,
          station: "MAIN",
          widthMm: 80,
          codePage: "CP857",
          locale: "az",
          lines: [{ qty: 1, description: "Soup" }],
        },
      };
      const job = await prisma.printJob.create({
        data: {
          organizationId,
          ticketId: (
            await prisma.ticket.create({
              data: {
                organizationId,
                outletId: outlet.id,
                tableId: table.id,
                covers: 1,
                subtotalAzn: 1,
                totalAzn: 1,
              },
            })
          ).id,
          type: "KITCHEN_TICKET",
          status: "QUEUED",
          relayStatus: "PENDING",
          fnbPrinterId: printer.id,
          relayDeviceId: relayDevice.id,
          clientPrintJobId,
          payload,
        },
      });

      const seqs: number[] = [];
      const claimThisJob = async () => {
        const claimed = await claimQueuedRelayPrintJobs(organizationId, relayDevice.id);
        const row = claimed.find((c) => c.id === job.id);
        if (!row) throw new Error("expected claimed job");
        seqs.push(row.relayDeliverySeq);
        return row;
      };
      const failUnreachable = async (deliverySeq: number) => {
        await applyRelayPrintAck({
          organizationId,
          clientPrintJobId,
          deliverySeq,
          outcome: PRINT_ERROR_PRINTER_UNREACHABLE,
        });
        await prisma.printJob.update({
          where: { id: job.id },
          data: { nextAutoRetryAt: new Date(Date.now() - 60_000) },
        });
        await runScheduledAutoRetries(organizationId, relayDevice.id);
      };

      const first = await claimThisJob();
      await failUnreachable(first.relayDeliverySeq);
      for (let i = 0; i < 3; i++) {
        const row = await claimThisJob();
        await failUnreachable(row.relayDeliverySeq);
      }
      expect(seqs).toEqual([1, 2, 3, 4]);

      const manual = await requeuePrintJobForRelay(organizationId, job.id);
      expect(manual && "job" in manual).toBe(true);
      const afterManual = await claimThisJob();
      expect(afterManual.relayDeliverySeq).toBe(5);

      await failUnreachable(afterManual.relayDeliverySeq);
      await prisma.printJob.update({
        where: { id: job.id },
        data: { autoRetryCount: 0, nextAutoRetryAt: new Date(Date.now() - 60_000) },
      });
      await runScheduledAutoRetries(organizationId, relayDevice.id);
      const afterManualAuto = await claimThisJob();
      expect(afterManualAuto.relayDeliverySeq).toBe(6);
      expect(new Set(seqs).size).toBe(seqs.length);
    });
  });
});
