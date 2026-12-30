import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  canShowNewModeGarson,
  canShowNewModeKds,
  canShowNewModePrintQueue,
  kitchenKdsModuleEnabled,
  outletTillCapFromProfile,
} from "@/lib/new-mode/kitchen-print-menu";
import type { OpsNavProfile } from "@era/satellite-kit/ui";

function profile(over: Partial<OpsNavProfile> = {}): OpsNavProfile {
  return {
    login: "w",
    role: "WAITER",
    permissions: [],
    presets: ["restaurant"],
    modules: ["fnb_kitchen_kds"],
    edition: "mvp",
    pin: true,
    isOwner: false,
    raw: { selectedOutlet: { capabilities: { till: true, tables: true } } },
    ...over,
  };
}

const waiterKitchen = { permissions: [PERMISSIONS.SCREEN_WAITER_KITCHEN] };
const kdsOnly = { permissions: [PERMISSIONS.SCREEN_KDS] };
const linesOnly = { permissions: [PERMISSIONS.TICKETS_LINES] };
const salesOnly = { permissions: [PERMISSIONS.SCREEN_SALES] };

describe("new-mode kitchen / print overflow menu visibility", () => {
  it("requires till cap on selected outlet", () => {
    const me = { permissions: [PERMISSIONS.SCREEN_WAITER_KITCHEN] };
    const noTill = profile({
      raw: { selectedOutlet: { capabilities: { till: false, tables: true } } },
    });
    expect(outletTillCapFromProfile(noTill)).toBe(false);
    expect(canShowNewModeGarson(me, noTill)).toBe(false);
    expect(canShowNewModePrintQueue(me, noTill)).toBe(false);
  });

  it("garson needs fnb_kitchen_kds module and SCREEN_WAITER_KITCHEN", () => {
    const pr = profile();
    expect(kitchenKdsModuleEnabled(pr)).toBe(true);
    expect(canShowNewModeGarson(waiterKitchen, pr)).toBe(true);
    expect(canShowNewModeGarson(kdsOnly, pr)).toBe(false);
    expect(canShowNewModeGarson(waiterKitchen, profile({ modules: [] }))).toBe(false);
  });

  it("kds needs module and SCREEN_KDS", () => {
    const pr = profile();
    expect(canShowNewModeKds(kdsOnly, pr)).toBe(true);
    expect(canShowNewModeKds(waiterKitchen, pr)).toBe(false);
  });

  it("print queue allows waiter kitchen, lines, sales, or kds (same as FnbOpsShell)", () => {
    const pr = profile();
    expect(canShowNewModePrintQueue(linesOnly, pr)).toBe(true);
    expect(canShowNewModePrintQueue(salesOnly, pr)).toBe(true);
    expect(canShowNewModePrintQueue(kdsOnly, pr)).toBe(true);
    expect(canShowNewModePrintQueue(waiterKitchen, pr)).toBe(true);
  });
});