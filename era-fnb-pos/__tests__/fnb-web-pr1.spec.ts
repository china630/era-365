/**
 * PR1 web POS foundation — unit coverage (auto-open, clock-in, guards, UI contracts).
 */
jest.mock("@era/satellite-kit", () => ({
  resolveOperatingMode: jest.fn(async () => "DEDICATED"),
  resolveDefaultDevicesForSatellite: jest.fn(() => ({
    fiscalDeviceId: null,
    bankTerminalId: null,
  })),
}));

jest.mock("@/lib/pms-bridge-client", () => ({
  reportPosShiftStatusBestEffort: jest.fn(async () => undefined),
  reportPosShiftStatus: jest.fn(async () => undefined),
  isPmsStubMode: jest.fn(async () => true),
}));

import { Prisma } from "@prisma/client";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { fnbCan } from "@/lib/auth/permission-check";
import { ticketOutletMatches } from "@/lib/ticket-outlet-guard";
import { pinSessionRosterId } from "@/lib/pin-session-roster";
import { insertOpenPosShiftOrGetExisting } from "@/lib/open-shift";
import fs from "node:fs";
import path from "node:path";

describe("fnb-web-pr1", () => {
  it("ticketOutletMatches requires session outlet", () => {
    expect(ticketOutletMatches({ outletId: "o1" }, "o1")).toBe(true);
    expect(ticketOutletMatches({ outletId: "o1" }, "o2")).toBe(false);
    expect(ticketOutletMatches({ outletId: "o1" }, null)).toBe(false);
  });

  it("pinSessionRosterId only for pin sessions", () => {
    expect(pinSessionRosterId({ pin: true, sub: "rost-1" })).toBe("rost-1");
    expect(pinSessionRosterId({ pin: false, sub: "rost-1" })).toBeNull();
  });

  it("dashboard waiter without screen:sales cannot read sales gate", () => {
    const waiter = { role: "FB_WAITER", permissions: [], pin: true };
    expect(fnbCan(waiter, PERMISSIONS.SCREEN_SALES)).toBe(false);
    const cashier = {
      role: "FB_CASHIER",
      permissions: [PERMISSIONS.SCREEN_SALES],
      pin: true,
    };
    expect(fnbCan(cashier, PERMISSIONS.SCREEN_SALES)).toBe(true);
  });

  it("insertOpenPosShiftOrGetExisting recovers from P2002 race", async () => {
    const raced = {
      id: "shift-existing",
      outletId: "out-1",
      status: "OPEN",
      outlet: { id: "out-1", code: "T1" },
    };
    const tx = {
      posShift: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(raced),
        create: jest.fn().mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError("Unique", {
            code: "P2002",
            clientVersion: "test",
          }),
        ),
      },
    };
    const out = await insertOpenPosShiftOrGetExisting(tx as never, {
      organizationId: "org",
      outletId: "out-1",
      openingCash: 0,
      openedBy: "actor",
      fiscalDeviceId: null,
      bankTerminalId: null,
    });
    expect(out.created).toBe(false);
    expect(out.shift.id).toBe("shift-existing");
  });

  it("StaffCardSwitch posts login+pin (no staffId, no staff list host fetch)", () => {
    const switchSrc = fs.readFileSync(
      path.join(__dirname, "../src/components/access-card/StaffCardSwitch.tsx"),
      "utf8",
    );
    const hostSrc = fs.readFileSync(
      path.join(__dirname, "../src/components/access-card/StaffCardSwitchHost.tsx"),
      "utf8",
    );
    expect(switchSrc).toMatch(/JSON\.stringify\(\{\s*login,\s*pin\s*\}\)/);
    expect(switchSrc).not.toMatch(/staffId/);
    expect(hostSrc).not.toMatch(/data\?\.staff/);
  });

  it("auth_pin schema is login+pin only", () => {
    const pinSrc = fs.readFileSync(
      path.join(__dirname, "../nest/native/controllers/auth_pin.ts"),
      "utf8",
    );
    expect(pinSrc).toMatch(/login: z\.string\(\)/);
    expect(pinSrc).not.toMatch(/staffId/);
  });
});