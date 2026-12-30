/**
 * SHARED tenancy with two orgs on real Postgres through Nest controllers.
 */
import { randomBytes } from "node:crypto";
import { HttpException } from "@nestjs/common";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const POOL_BOTH = [ORG_A, ORG_B];

jest.mock("@/lib/cron-organization-ids", () => ({
  fetchHotelPoolOrganizationIds: jest.fn(async () => [ORG_A, ORG_B]),
}));

jest.mock("@/lib/auth/session", () => ({
  getSatelliteSession: jest.fn(),
}));

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    listCronOrganizationIds: jest.fn(async (fetch: () => Promise<string[]>) => fetch()),
    requireSatelliteModule: jest.fn(async () => undefined),
    verifyAgencySession: jest.fn(),
  };
});

import {
  clearLoginOrgNoCacheForTests,
  clearProcessOrganizationBind,
  getRuntimeConfigMemory,
  resetRuntimeConfigForTests,
  runWithSatelliteTenant,
  upsertLoginOrgNo,
} from "@era/satellite-kit";

function setSharedRuntimeConfig(extra?: { vendorBridgesEnabled?: boolean }): void {
  const mem = getRuntimeConfigMemory();
  mem.deploymentTopology = "SHARED";
  if (extra?.vendorBridgesEnabled !== undefined) {
    mem.vendorBridgesEnabled = extra.vendorBridgesEnabled;
  }
}
import { prisma } from "@/lib/prisma";
import { InternalV1CityLedgerPaymentAppliedController } from "../../../nest/native/controllers/internal_v1_city-ledger_payment-applied";
import { ServiceGuestRequestController } from "../../../nest/native/controllers/service_guest-request";
import { ImportController } from "../../../nest/native/controllers/import";
import { getSatelliteSession } from "@/lib/auth/session";
import { verifyAgencySession } from "@era/satellite-kit";
import { hashPassword } from "@/lib/auth/password";
import { IntegrationsElektrawebBridgeLoginController } from "../../../nest/native/controllers/integrations_elektraweb-bridge_login";
import { getChannelManagerBindingByIbeKey, getChannelManagerBindingByPropertyId } from "@/lib/channel/channel-manager-binding.service";
import { findOrgIdByWebsiteSlug } from "@/lib/services/hotel-website.service";
import {
  resolveOrganizationIdForFiscalDocument,
  resolveUniqueRoomAcrossPool,
} from "@/lib/pool-tenant-resolve";
import { SettlementPendingController } from "../../../nest/native/controllers/settlement_pending";
import { PmsInHouseController } from "../../../nest/native/controllers/pms_in-house";
import { PosRoomChargeController } from "../../../nest/native/controllers/pos_room-charge";
import { AgencyReservationsController } from "../../../nest/native/controllers/agency_reservations";
import { PublicV1AvailabilityController } from "../../../nest/native/controllers/public_v1_availability";
import { IntegrationsElektrawebBridgeHealthController } from "../../../nest/native/controllers/integrations_elektraweb-bridge_health";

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
    resetRuntimeConfigForTests();
    setSharedRuntimeConfig();
    clearProcessOrganizationBind();
  });

  afterAll(() => {
    resetRuntimeConfigForTests();
  });

  beforeEach(() => {
    clearProcessOrganizationBind();
    setSharedRuntimeConfig();
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo("104221", ORG_A);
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

  it("settlement pending lists only charges for POS bridge secret org header", async () => {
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

  it("staff cookie settlement pending and pms/in-house bind ORG_A only", async () => {
    const tag = `staff-${Date.now()}`;
    const refA = `staff-a-${tag}`;
    const refB = `staff-b-${tag}`;
    const businessDate = new Date("2026-06-01T00:00:00Z");
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.settlementPendingCharge.create({
        data: {
          organizationId: ORG_A,
          sourceSystem: "FNB_POS",
          sourceOrgId: "fnb-a",
          sourceRef: refA,
          idempotencyKey: refA,
          amount: 3,
          revenueCode: "FOOD",
          description: "Staff A",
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
          amount: 9,
          revenueCode: "FOOD",
          description: "Staff B",
          businessDate,
        },
      });
    });

    const sessionMock = getSatelliteSession as jest.Mock;
    sessionMock.mockResolvedValue({
      sub: "staff-user-a",
      login: "staff-a",
      role: "BUSINESS_OWNER",
      organizationId: ORG_A,
      isOwner: true,
    });

    const settlement = new SettlementPendingController();
    const rows = (await settlement.get_1(
      mockReq("/api/settlement/pending", { headers: { cookie: "era_hotel_session=fake" } }) as never,
    )) as { sourceRef: string }[];
    expect(rows.some((r) => r.sourceRef === refA)).toBe(true);
    expect(rows.some((r) => r.sourceRef === refB)).toBe(false);

    const inHouse = new PmsInHouseController();
    const guests = (await inHouse.get_0(
      mockReq("/api/pms/in-house", { headers: { cookie: "era_hotel_session=fake" } }) as never,
    )) as unknown[];
    expect(Array.isArray(guests)).toBe(true);
  });

  it("staff room-charge runs inside staff session org", async () => {
    const tag = `rc-${Date.now()}`;
    const folioId = await seedFolio(ORG_A, tag);
    const room = await seedRoom(ORG_A, `RC-${tag}`);
    const reservationId = await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.revenueCode.upsert({
        where: { organizationId_code: { organizationId: ORG_A, code: "FOOD" } },
        create: { organizationId: ORG_A, code: "FOOD", name: "Food" },
        update: {},
      });
      const folio = await prisma.folio.findUnique({ where: { id: folioId } });
      await prisma.reservation.update({
        where: { id: folio!.reservationId! },
        data: { roomId: room.id, status: "IN_HOUSE" },
      });
      return folio!.reservationId!;
    });

    (getSatelliteSession as jest.Mock).mockResolvedValue({
      sub: "staff-rc",
      login: "staff-rc",
      role: "BUSINESS_OWNER",
      organizationId: ORG_A,
      isOwner: true,
    });

    const ctrl = new PosRoomChargeController();
    await expect(
      ctrl.post_0(
        mockReq("/api/pos/room-charge", {
          method: "POST",
          headers: { cookie: "era_hotel_session=fake" },
          body: {
            reservationId,
            revenueCode: "FOOD",
            amount: 12,
            description: "minibar",
            externalTicketId: `tkt-${tag}`,
          },
        }) as never,
      ),
    ).rejects.toMatchObject({ status: 201 });
  });

  it("agency reservations list under agency session org", async () => {
    const agency = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      prisma.agency.create({
        data: { organizationId: ORG_A, code: `AG-${Date.now()}`, name: "Test Agency" },
      }),
    );
    (verifyAgencySession as jest.Mock).mockResolvedValue({
      sub: "agency-sub",
      organizationId: ORG_A,
      agencyId: agency.id,
      agencyCode: agency.code,
      email: "agency@test.example",
    });

    const ctrl = new AgencyReservationsController();
    const body = await ctrl.get_0(
      mockReq("/api/agency/reservations", { headers: { cookie: "era_agency_session=fake" } }) as never,
    );
    expect((body as { agencyId: string }).agencyId).toBe(agency.id);
  });

  it("IBE availability resolves binding and runs tenant callback", async () => {
    const ibeKey = `pk_test_${Date.now()}`;
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.channelManagerBinding.upsert({
        where: { organizationId: ORG_A },
        create: {
          organizationId: ORG_A,
          provider: "stub",
          ibePublishableKey: ibeKey,
          ibeAllowedOrigins: ["https://ibe.example"],
        },
        update: { ibePublishableKey: ibeKey },
      });
    });
    const binding = await getChannelManagerBindingByIbeKey(ibeKey);
    expect(binding?.organizationId).toBe(ORG_A);

    const httpRes = {
      statusCode: 200,
      headers: {} as Record<string, string>,
      setHeader(key: string, value: string) {
        this.headers[key] = value;
      },
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };
    const ctrl = new PublicV1AvailabilityController();
    await ctrl.get_0(
      mockReq(`/api/public/v1/availability?nights=1`, {
        headers: { authorization: `Bearer ${ibeKey}`, origin: "https://ibe.example" },
      }) as never,
      httpRes as never,
    );
    expect(httpRes.statusCode).not.toBe(503);
  });

  it("public site slug pool lookup binds tenant for prisma", async () => {
    const slug = `site-${Date.now()}`;
    const emptyDoc = "{}";
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.hotelWebsiteConfig.upsert({
        where: { organizationId: ORG_A },
        create: {
          organizationId: ORG_A,
          slug,
          enabled: true,
          themeJson: emptyDoc,
          heroJson: emptyDoc,
          blocksJson: emptyDoc,
          restaurantSectionJson: emptyDoc,
          otaBookingConfigJson: emptyDoc,
        },
        update: { slug, enabled: true },
      });
    });
    const orgId = await findOrgIdByWebsiteSlug(slug);
    expect(orgId).toBe(ORG_A);
  });

  it("Elektraweb bridge health with bridge JWT reads policy in tenant", async () => {
    const priorFlag = process.env.ELEKTRAWEB_BRIDGE_ENABLED;
    const priorJwt = process.env.AUTH_JWT_SECRET;
    process.env.ELEKTRAWEB_BRIDGE_ENABLED = "1";
    process.env.AUTH_JWT_SECRET = randomBytes(32).toString("hex");
    setSharedRuntimeConfig({ vendorBridgesEnabled: true });
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.elektrawebBridgePolicy.upsert({
        where: { organizationId: ORG_A },
        create: {
          organizationId: ORG_A,
          inboundEnabled: true,
          writeEnabled: false,
          elektrawebHotelId: 42,
        },
        update: { inboundEnabled: true, elektrawebHotelId: 42 },
      });
    });
    const ctrl = new IntegrationsElektrawebBridgeHealthController();
    const health = await ctrl.get_0(
      mockReq("/api/integrations/elektraweb-bridge/health", {
        headers: { authorization: "Bearer ew-bridge-integration-token" },
      }) as never,
    );
    expect((health as { organizationId: string }).organizationId).toBe(ORG_A);
    if (priorFlag === undefined) delete process.env.ELEKTRAWEB_BRIDGE_ENABLED;
    else process.env.ELEKTRAWEB_BRIDGE_ENABLED = priorFlag;
    if (priorJwt === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = priorJwt;
  });

  it("Channex binding lookup by property id", async () => {
    const propertyId = `prop-${Date.now()}`;
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      await prisma.channelManagerBinding.upsert({
        where: { organizationId: ORG_B },
        create: {
          organizationId: ORG_B,
          provider: "channex",
          channexPropertyId: propertyId,
        },
        update: { channexPropertyId: propertyId, provider: "channex" },
      });
    });
    const binding = await getChannelManagerBindingByPropertyId(propertyId);
    expect(binding?.organizationId).toBe(ORG_B);
  });

  it("duplicate room number across pool returns 409", async () => {
    const n = `DUP-${Date.now()}`;
    await seedRoom(ORG_A, n);
    await seedRoom(ORG_B, n);
    await expect(resolveUniqueRoomAcrossPool(n)).rejects.toMatchObject({ status: 409 });
  });

  it("duplicate invoice number across pool returns 409 on fiscal resolve", async () => {
    const inv = `INV-DUP-${Date.now()}`;
    const tagA = `fa-${Date.now()}`;
    const tagB = `fb-${Date.now() + 1}`;
    const folioA = await seedFolio(ORG_A, tagA);
    const folioB = await seedFolio(ORG_B, tagB);
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      const folio = await prisma.folio.findUnique({ where: { id: folioA } });
      await prisma.fiscalDocument.create({
        data: {
          organizationId: ORG_A,
          reservationId: folio!.reservationId!,
          folioId: folioA,
          invoiceNumber: inv,
        },
      });
    });
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      const folio = await prisma.folio.findUnique({ where: { id: folioB } });
      await prisma.fiscalDocument.create({
        data: {
          organizationId: ORG_B,
          reservationId: folio!.reservationId!,
          folioId: folioB,
          invoiceNumber: inv,
        },
      });
    });
    await expect(resolveOrganizationIdForFiscalDocument({ invoiceNumber: inv })).rejects.toMatchObject({
      status: 409,
    });
  });

  it("guest-request rejects unauthenticated org header without roomNumber", async () => {
    const ctrl = new ServiceGuestRequestController();
    await expect(
      ctrl.post_0(
        mockReq("/api/service/guest-request", {
          method: "POST",
          headers: { "x-era-organization-id": ORG_B },
          body: { title: "Spoofed org header" },
        }) as never,
      ),
    ).rejects.toMatchObject({ status: 400 });
    const count = await runWithSatelliteTenant({ organizationId: ORG_B }, async () =>
      prisma.maintenanceWorkOrder.count({ where: { title: "Spoofed org header" } }),
    );
    expect(count).toBe(0);
  });

  it("Elektraweb bridge login runs user and policy load inside login org", async () => {
    const tag = `ew-login-${Date.now()}`;
    const password = `pw-${tag}-x`;
    const login = `ewuser-${tag}`;
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      const role = await prisma.role.upsert({
        where: { organizationId_code: { organizationId: ORG_A, code: "BUSINESS_OWNER" } },
        create: {
          organizationId: ORG_A,
          code: "BUSINESS_OWNER",
          name: "Owner",
          permissionsJson: "[]",
        },
        update: {},
      });
      await prisma.user.create({
        data: {
          organizationId: ORG_A,
          login,
          passwordHash: await hashPassword(password),
          fullName: "EW Login",
          roleId: role.id,
          status: "ACTIVE",
        },
      });
      await prisma.elektrawebBridgePolicy.upsert({
        where: { organizationId: ORG_A },
        create: {
          organizationId: ORG_A,
          inboundEnabled: true,
          writeEnabled: false,
          elektrawebHotelId: 77,
        },
        update: { inboundEnabled: true, elektrawebHotelId: 77 },
      });
    });

    const priorFlag = process.env.ELEKTRAWEB_BRIDGE_ENABLED;
    const priorJwt = process.env.AUTH_JWT_SECRET;
    process.env.ELEKTRAWEB_BRIDGE_ENABLED = "1";
    process.env.AUTH_JWT_SECRET = randomBytes(32).toString("hex");
    setSharedRuntimeConfig({ vendorBridgesEnabled: true });

    const ctrl = new IntegrationsElektrawebBridgeLoginController();
    const body = await ctrl.post_0(
      mockReq("/api/integrations/elektraweb-bridge/login", {
        method: "POST",
        body: { login, password, orgNo: "104221" },
      }) as never,
    );
    expect((body as { organizationId: string }).organizationId).toBe(ORG_A);
    expect((body as { elektrawebHotelId: number }).elektrawebHotelId).toBe(77);
    expect((body as { token?: string }).token).toBeTruthy();

    if (priorFlag === undefined) delete process.env.ELEKTRAWEB_BRIDGE_ENABLED;
    else process.env.ELEKTRAWEB_BRIDGE_ENABLED = priorFlag;
    if (priorJwt === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = priorJwt;
  });
});