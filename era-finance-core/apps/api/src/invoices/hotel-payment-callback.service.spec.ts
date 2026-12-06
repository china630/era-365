import { HotelPaymentCallbackService } from "./hotel-payment-callback.service";
import { getTenantContext } from "../prisma/tenant-context";

function requireTenant(organizationId?: string): void {
  const ctx = getTenantContext();
  if (!ctx || ctx.skipTenantFilter || !ctx.organizationId) {
    throw new Error("Tenant context required");
  }
  if (organizationId && ctx.organizationId !== organizationId) {
    throw new Error(`tenant mismatch ${ctx.organizationId}`);
  }
}

describe("HotelPaymentCallbackService tenant context", () => {
  const prevCron = process.env.ERA_HOTEL_PAYMENT_CALLBACK_CRON;

  afterEach(() => {
    if (prevCron === undefined) delete process.env.ERA_HOTEL_PAYMENT_CALLBACK_CRON;
    else process.env.ERA_HOTEL_PAYMENT_CALLBACK_CRON = prevCron;
  });

  it("retries pending callbacks per organization with the tenant guard on", async () => {
    delete process.env.ERA_HOTEL_PAYMENT_CALLBACK_CRON;
    const seen: string[] = [];
    const prisma = {
      organization: {
        findMany: jest.fn(async () => [{ id: "org-a" }, { id: "org-b" }]),
      },
      hotelPaymentCallbackOutbox: {
        findMany: jest.fn(async (args: { where: { organizationId: string } }) => {
          requireTenant(args.where.organizationId);
          seen.push(args.where.organizationId);
          return [];
        }),
      },
    };
    const svc = new HotelPaymentCallbackService(prisma as never);
    await svc.processPendingOutbox();
    expect(seen).toEqual(["org-a", "org-b"]);
  });

  it("reconciles paid hotel invoices inside each organization", async () => {
    delete process.env.ERA_HOTEL_PAYMENT_CALLBACK_CRON;
    const prisma = {
      organization: {
        findMany: jest.fn(async () => [{ id: "org-a" }]),
      },
      invoice: {
        findMany: jest.fn(async (args: { where: { organizationId: string } }) => {
          requireTenant(args.where.organizationId);
          return [];
        }),
      },
    };
    const svc = new HotelPaymentCallbackService(prisma as never);
    await svc.reconcilePaidHotelInvoices();
    expect(prisma.invoice.findMany).toHaveBeenCalledTimes(1);
  });

  it("enqueues a callback inside that organization's tenant context", async () => {
    let saw = "";
    const prisma = {
      hotelPaymentCallbackOutbox: {
        upsert: jest.fn(async (args: { create: { organizationId: string } }) => {
          requireTenant(args.create.organizationId);
          saw = args.create.organizationId;
          return { id: "row-1" };
        }),
        findUnique: jest.fn(async () => {
          requireTenant("org-a");
          return null;
        }),
      },
    };
    const svc = new HotelPaymentCallbackService(prisma as never);
    await svc.enqueueAndDeliverAsync({
      organizationId: "org-a",
      folioId: "folio-1",
      invoiceId: "inv-1",
      paymentId: "pay-1",
      amountAzn: 10,
      fullyPaid: true,
    });
    expect(saw).toBe("org-a");
  });
});
