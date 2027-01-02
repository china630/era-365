import { eraFiscalLiveEnabled } from "@/lib/fiscal-live";
import {
  dishesForOrderGrid,
  filterDishesForQuery,
  normalizeDishSearchText,
} from "@/lib/new-mode/dish-search";
import { parsePayFiscalUi } from "@/lib/new-mode/pay-fiscal-ui";
import { shouldOpenBrowserPrecheck } from "@/lib/new-mode/precheck-print";
import fs from "fs";
import path from "path";

describe("fnb-web-pr2", () => {
  it("filterDishesForQuery matches name and PLU case-insensitively", () => {
    const rows = [
      { id: "1", plu: "PLU-01", name: "Dolma", priceAzn: 5, categoryName: "Hot" },
      { id: "2", plu: "X99", name: "Çörək", priceAzn: 1, categoryName: "Bread" },
    ];
    expect(filterDishesForQuery(rows, "dol").map((r) => r.id)).toEqual(["1"]);
    expect(filterDishesForQuery(rows, "x99").map((r) => r.id)).toEqual(["2"]);
    expect(filterDishesForQuery(rows, "  ")).toEqual([]);
  });

  it("dishesForOrderGrid shows all items when menu search is empty", () => {
    const dishes = [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
    ];
    const rows = [
      { id: "a", plu: "1", name: "A", priceAzn: 1, categoryName: "c" },
      { id: "b", plu: "2", name: "B", priceAzn: 2, categoryName: "c" },
    ];
    expect(dishesForOrderGrid(dishes, rows, "")).toEqual(dishes);
    expect(dishesForOrderGrid(dishes, rows, "  ")).toEqual(dishes);
    expect(dishesForOrderGrid(dishes, rows, "b").map((d) => d.id)).toEqual(["b"]);
  });

  it("normalizeDishSearchText ignores diacritics", () => {
    expect(normalizeDishSearchText("Çay")).toBe(normalizeDishSearchText("cay"));
    expect(normalizeDishSearchText("Dönər")).toBe(normalizeDishSearchText("doner"));
    const rows = [{ id: "1", plu: "1", name: "Çay", priceAzn: 1, categoryName: "x" }];
    expect(filterDishesForQuery(rows, "cay").map((r) => r.id)).toEqual(["1"]);
  });

  it("shouldOpenBrowserPrecheck skips when print job queued or printer configured", () => {
    expect(shouldOpenBrowserPrecheck({ printJobId: "pj1" })).toBe(true);
    expect(shouldOpenBrowserPrecheck({ queued: true })).toBe(false);
    expect(shouldOpenBrowserPrecheck({ printerConfigured: true })).toBe(false);
    expect(shouldOpenBrowserPrecheck({ printerConfigured: false })).toBe(true);
    expect(shouldOpenBrowserPrecheck({})).toBe(true);
  });

  it("parsePayFiscalUi maps fiscal skipReason and success", () => {
    expect(parsePayFiscalUi({ fiscal: { skipReason: "DONE", receiptId: "r1", qrPayload: "qr" } }).kind).toBe(
      "done",
    );
    expect(parsePayFiscalUi({ fiscal: { skipReason: "NOT_CONFIGURED" } }).kind).toBe("not_configured");
    expect(parsePayFiscalUi({ fiscal: { skipReason: "DELEGATED_HOTEL" } }).kind).toBe("delegated_hotel");
    expect(parsePayFiscalUi({ fiscal: { skipped: true, skipReason: "OFFLINE" } }).kind).toBe("skipped");
  });

  it("eraFiscalLiveEnabled reads ERA_FISCAL_LIVE", () => {
    const prev = process.env.ERA_FISCAL_LIVE;
    process.env.ERA_FISCAL_LIVE = "true";
    expect(eraFiscalLiveEnabled()).toBe(true);
    process.env.ERA_FISCAL_LIVE = "0";
    expect(eraFiscalLiveEnabled()).toBe(false);
    process.env.ERA_FISCAL_LIVE = prev;
  });

  it("shifts_open uses eraFiscalLiveEnabled and outlet-scoped shift lookup", () => {
    const src = fs.readFileSync(
      path.join(__dirname, "../nest/native/controllers/shifts_open.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/isEraFiscalLive/);
    expect(src).toMatch(/eraFiscalLiveEnabled/);
    expect(src).toMatch(/findOpenPosShiftForOutlet/);
    expect(src).toMatch(/outletId/);
  });

  it("void ticket body allows optional reason", () => {
    const src = fs.readFileSync(
      path.join(__dirname, "../nest/native/controllers/tickets__id_void.ts"),
      "utf8",
    );
    expect(src).toMatch(/reason: z\.string\(\)\.trim\(\)\.max\(500\)\.optional\(\)/);
  });
});