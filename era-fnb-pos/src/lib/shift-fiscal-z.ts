import {
  listDevices,
  resolveFiscalDriverByProvider,
  FiscalError,
} from "@era/fiscal";
import { getAdminFiscalContext } from "@/lib/fiscal-context";

export type FiscalZResult = {
  status: "DONE" | "NOT_CONFIGURED" | "HOTEL" | "PENDING";
  reportId: string | null;
  detail: string | null;
};

/** Ask the kit for a fiscal Z when this outlet owns the cash register. Close still proceeds on failure. */
export async function requestFiscalZ(input: {
  organizationId: string;
  outletCode: string;
  fiscalDeviceId: string | null;
}): Promise<FiscalZResult> {
  const ctx = await getAdminFiscalContext(input.organizationId);
  if (ctx.fiscalizeOnParent || ctx.fiscalRoute === "VIA_HOTEL_HUB") {
    return { status: "HOTEL", reportId: null, detail: "VIA_HOTEL_HUB: fiskal otel tərəfindən" };
  }
  if (!input.fiscalDeviceId) {
    return { status: "NOT_CONFIGURED", reportId: null, detail: "Kassa qoşulmayıb" };
  }
  try {
    const devices = listDevices({
      organizationId: input.organizationId,
      outletCode: input.outletCode,
      kind: "FISCAL_KKM",
    });
    const device = devices.find((row) => row.id === input.fiscalDeviceId) ?? devices[0];
    if (!device) {
      return { status: "NOT_CONFIGURED", reportId: null, detail: "Kassa qoşulmayıb" };
    }
    const driver = resolveFiscalDriverByProvider(device.providerId, device);
    const report = await driver.zReport({
      organizationId: input.organizationId,
      outletCode: input.outletCode,
      fiscalDeviceId: device.id,
    });
    return { status: "DONE", reportId: report.reportId, detail: report.driver };
  } catch (err) {
    const detail = err instanceof FiscalError ? err.code : err instanceof Error ? err.message : "z_failed";
    return { status: "PENDING", reportId: null, detail };
  }
}
