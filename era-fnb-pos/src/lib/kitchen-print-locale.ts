import { prisma } from "@/lib/prisma";

const PRINT_LOCALES = new Set(["az", "ru", "en"]);

function normalizePrintLocale(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  if (PRINT_LOCALES.has(value)) return value;
  return null;
}

/**
 * Kitchen ticket language is the outlet primary language (spec §23.3.5).
 * Reads outlet then org `FnbSetting` keys `print.locale` / `locale`. Default AZ.
 * Independent of the staff UI locale.
 */
export async function resolveKitchenPrintLocale(
  organizationId: string,
  outletId: string | null | undefined,
): Promise<string> {
  const keys = ["print.locale", "locale"] as const;
  const read = (valueJson: unknown): string | null =>
    normalizePrintLocale(
      valueJson && typeof valueJson === "object" && !Array.isArray(valueJson)
        ? ((valueJson as { locale?: unknown }).locale ?? valueJson)
        : valueJson,
    );
  if (outletId) {
    for (const key of keys) {
      const outletRow = await prisma.fnbSetting.findFirst({
        where: { organizationId, outletId, key },
      });
      const fromOutlet = read(outletRow?.valueJson);
      if (fromOutlet) return fromOutlet;
    }
  }
  for (const key of keys) {
    const orgRow = await prisma.fnbSetting.findFirst({
      where: { organizationId, outletId: null, key },
    });
    const fromOrg = read(orgRow?.valueJson);
    if (fromOrg) return fromOrg;
  }
  return "az";
}
