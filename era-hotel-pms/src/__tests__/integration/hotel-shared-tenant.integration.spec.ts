/**
 * SHARED tenancy with two orgs on real Postgres through Nest controllers.
 */
import { HttpException } from "@nestjs/common";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const POOL_BOTH = [ORG_A, ORG_B];

jest.mock("@/lib/cron-organization-ids", () => ({
  fetchHotelPoolOrganizationIds: jest.fn(async () => [ORG_A, ORG_B]),
}));

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    listCronOrganizationIds: jest.fn(async (fetch: () => Promise<string[]>) => fetch()),
  };
});

import { clearProcessOrganizationBind } from "../../../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import { runWithSatelliteTenant } from "../../../../packages/satellite-kit/src/tenancy/satellite-tenant-context";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "../../../../packages/satellite-kit/src/tenancy/runtime-config-memory";
import { prisma } from "@/lib/prisma";
import { InternalV1CityLedgerPaymentAppliedController } from "../../../nest/native/controllers/internal_v1_city-ledger_payment-applied";
import { ServiceGuestRequestController } from "../../../nest/native/controllers/service_guest-request";
import { ImportController } from "../../../nest/native/controllers/import";
import { SettlementPendingController } from "../../../nest/native/controllers/settlement_pending";

type MockHttpRequest = {
  originalUrl?: string;
  url?: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  get?: (name: string) => string | undefined;
  params?: Record<string, string>;
};

function mockReq(path: string, init: Partial<MockHttpRequest> = {}): MockHttpRequest {
  const headerMap = new Map(
    Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]),
  );
  const readHeader = (name: string): string | undefined => headerMap.get(name.toLowerCase());
  return {
    originalUrl: path,
    url: path,
    method: init.method ?? "GET",
    body: init.body,
    headers: init.headers,
    get: (name: string) => readHeader(name),
    params: init.params,
  };
}

async function seedFolio(organizationId: string, tag: string) {
  return runWithSatelliteTenant({ organizationId }, async () => {
    const roomType = await prisma.roomType.create({
      data: { organizationId, code: `rt-${tag}`, name: `Type ${tag}`, baseQuota: 10 },
    });
    const ratePlan = await prisma.ratePlan.create({
      data: {
        organizationId,
        code: `rp-${tag}`,
        name: `Rate ${tag}`,
        type: "BASE",
        pricePerNight: 100,
      },
    });
    const guest = await prisma.guest.create({
      data: { organizationId, fullName: `Guest ${tag}` },
    });
    const reservation = await prisma.reservation.create({
      data: {
        organizationId,
        guestId: guest.id,
        roomTypeId: roomType.id,
        ratePlanId: ratePlan.id,
        checkInDate: new Date("2026-06-01T12:00:00Z"),
        checkOutDate: new Date("2026-06-03T12:00:00Z"),
        status: "IN_HOUSE",
        resNo: `RES-${tag}`,
      },
    });
    const folio = await prisma.folio.create({
      data: { organizationId, reservationId: reservation.id, type: "GUEST", status: "OPEN" },
    });
    return folio.id;
  });
}

async function seedRoom(organizationId: string, roomNumber: string) {
  return runWithSatelliteTenant({ organizationId }, async () => {
    const roomType = await prisma.roomType.create({
      data: { organizationId, code: `code-${roomNumber}`, name: `Type ${roomNumber}`, baseQuota: 10 },
    });
    return prisma.room.create({
      data: { organizationId, roomNumber, roomTypeId: roomType.id },
    });
  });
}

describe("hotel SHARED tenant integration", () => {
  beforeAll(async () => {
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
    clearProcessOrganizationBind();
  });

  afterAll(() => {
    resetRuntimeConfigMemoryForTests();
  });

  beforeEach(() => {
    clearProcessOrganizationBind();
    const { fetchHotelPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchHotelPoolOrganizationIds.mockReset();
    fetchHotelPoolOrganizationIds.mockResolvedValue([...POOL_BOTH]);
  });

  it("Finance payment-applied resolves organization from folio without org header", async () => {
    const tag = `pay-${Date.now()}`;
    const folioId = await seedFolio(ORG_A, tag);
    const token = "hotel-integration-finance-token";
    const prior = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = token;
    const ctrl = new InternalV1CityLedgerPaymentAppliedController();
    await expect(
      ctrl.post_0(
        mockReq("/api/internal/v1/city-ledger/payment-applied", {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: {
            folioId,
            invoiceId: "inv-integration",
            paymentId: `pid-${tag}`,
            amount: 10,
            currency: "AZN",
            fullyPaid: false,
          },
        }) as never,
      ),
    ).rejects.toThrow(/Payment method COMPANY_ACCOUNT/);
    if (prior === undefined) delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    else process.env.SATELLITE_EVENT_SERVICE_TOKEN = prior;
  });

  it("guest-request binds tenant via pool room scan and isolates orgs", async () => {
    const tag = Date.now();
    await seedRoom(ORG_A, `A-${tag}`);
    await seedRoom(ORG_B, `B-${tag}`);
    const prior = process.env.SERVICE_GUEST_TOKEN;
    delete process.env.SERVICE_GUEST_TOKEN;
    const ctrl = new ServiceGuestRequestController();
    const created = await ctrl.post_0(
      mockReq("/api/service/guest-request", {
        method: "POST",
        body: { title: "Towels", roomNumber: `A-${tag}` },
      }) as never,
    );
    expect(created.ok).toBe(true);
    const wo = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      prisma.maintenanceWorkOrder.findUnique({ where: { id: created.id }, select: { organizationId: true } }),
    );
    expect(wo?.organizationId).toBe(ORG_A);
    if (prior !== undefined) process.env.SERVICE_GUEST_TOKEN = prior;
  });

  it("import GET requires staff session (401 without cookie)", async () => {
    const ctrl = new ImportController();
    await expect(ctrl.get_0(mockReq("/api/import") as never)).rejects.toBeInstanceOf(HttpException);
    await expect(ctrl.get_0(mockReq("/api/import") as never)).rejects.toMatchObject({ status: 401 });
  });

  it("settlement pending lists only charges for staff session org", async () => {
    const tag = `set-${Date.now()}`;
    const refA = `src-a-${tag}`;
    const refB = `src-b-${tag}`;
    const businessDate = new Date("2026-06-01T00:00:00Z");
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.settlementPendingCharge.create({
        data: {
          organizationId: ORG_A,
          sourceSystem: "FNB_POS",
          sourceOrgId: "fnb-a",
          sourceRef: refA,
          idempotencyKey: refA,
          amount: 5,
          revenueCode: "FOOD",
          description: "Org A line",
          businessDate,
        },
      });
    });
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      await prisma.settlementPendingCharge.create({
        data: {
          organizationId: ORG_B,
          sourceSystem: "FNB_POS",
          sourceOrgId: "fnb-b",
          sourceRef: refB,
          idempotencyKey: refB,
          amount: 7,
          revenueCode: "FOOD",
          description: "Org B line",
          businessDate,
        },
      });
    });

    const priorBridge = process.env.POS_BRIDGE_SECRET;
    process.env.POS_BRIDGE_SECRET = "itest-pos-bridge";
    const ctrl = new SettlementPendingController();
    const rows = (await ctrl.get_1(
      mockReq("/api/settlement/pending", {
        headers: {
          "x-pos-bridge-secret": "itest-pos-bridge",
          "x-era-organization-id": ORG_A,
        },
      }) as never,
    )) as {
      id: string;
      sourceRef: string;
    }[];
    expect(rows.some((r) => r.sourceRef === refA)).toBe(true);
    expect(rows.some((r) => r.sourceRef === refB)).toBe(false);
    if (priorBridge === undefined) delete process.env.POS_BRIDGE_SECRET;
    else process.env.POS_BRIDGE_SECRET = priorBridge;
  });
});