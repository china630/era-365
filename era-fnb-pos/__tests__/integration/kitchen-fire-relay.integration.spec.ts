/**
 * Postgres: kitchen fire creates relay-printable PrintJob (payloadB64 + printerId).
 */
import { randomUUID } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { executeKitchenFire } from "@/lib/kitchen-fire.service";

describe("kitchen fire relay integration", () => {
  it("creates a print job with payloadB64 and clientPrintJobId", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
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
        code: `T-${Date.now()}`,
        name: "Table",
      },
    });
    const ticket = await prisma.ticket.create({
      data: {
        organizationId,
        outletId: outlet.id,
        tableId: table.id,
        covers: 2,
        subtotalAzn: 10,
        totalAzn: 10,
        lines: {
          create: {
            organizationId,
            description: "Test dish",
            qty: 1,
            unitPriceAzn: 10,
            kitchenStatus: "NEW",
            courseNumber: 1,
          },
        },
      },
      include: { lines: true },
    });

    const idem = `integration-fire-${ticket.id}`;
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
    expect(typeof payload?.payloadB64).toBe("string");
    expect((payload?.payloadB64 as string).length).toBeGreaterThan(10);
    expect(payload?.printerId).toBe(printer.id);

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
});