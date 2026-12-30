import { prisma } from "@/lib/prisma";

export type RoutedKitchenPrint = {
  documentType: "KITCHEN_TICKET" | "BAR_TICKET";
  fnbPrinterId: string;
  relayDeviceId: string | null;
  lineIds: string[];
};

type LineRow = {
  id: string;
  description: string;
  qty: number;
  notes: string | null;
  courseNumber: number;
  seatNo: number | null;
  menuItemId: string | null;
  menuItem: { station: string; categoryId: string | null } | null;
};

function documentTypeForStation(station: string): "KITCHEN_TICKET" | "BAR_TICKET" {
  const s = station.trim().toUpperCase();
  if (s === "BAR" || s.startsWith("BAR")) return "BAR_TICKET";
  return "KITCHEN_TICKET";
}

function routeKey(documentType: string, printerId: string) {
  return `${documentType}::${printerId}`;
}

/** One print job per printer per fire batch (spec §23.3.4). */
export async function routeKitchenPrintJobs(input: {
  organizationId: string;
  outletId: string;
  ticketId: string;
  tableId: string | null;
  hallId: string | null;
  deviceId: string | null;
  lines: LineRow[];
}): Promise<{ routes: RoutedKitchenPrint[]; missingPrinter: boolean }> {
  const routes = await prisma.fnbPrintRoute.findMany({
    where: { organizationId: input.organizationId, outletId: input.outletId },
    include: { printer: true },
  });
  const printers = await prisma.fnbPrinter.findMany({
    where: { organizationId: input.organizationId, outletId: input.outletId, active: true },
  });
  const defaultKitchen =
    printers.find((p) => p.kind === "NETWORK" && p.active) ?? printers[0] ?? null;

  const buckets = new Map<string, RoutedKitchenPrint>();
  let missingPrinter = false;

  for (const line of input.lines) {
    const station = line.menuItem?.station ?? "MAIN";
    const categoryId = line.menuItem?.categoryId ?? null;
    const documentType = documentTypeForStation(station);
    const match =
      routes.find(
        (r) =>
          r.documentType === documentType &&
          (r.deviceId == null || r.deviceId === input.deviceId) &&
          (r.hallId == null || r.hallId === input.hallId) &&
          (r.station == null || r.station === station) &&
          (r.categoryId == null || r.categoryId === categoryId),
      ) ??
      routes.find(
        (r) =>
          r.documentType === documentType &&
          r.station == null &&
          r.categoryId == null &&
          r.hallId == null &&
          r.deviceId == null,
      );
    const printerId = match?.printerId ?? defaultKitchen?.id ?? null;
    if (!printerId) {
      missingPrinter = true;
      continue;
    }
    const printer = printers.find((p) => p.id === printerId) ?? match?.printer ?? defaultKitchen;
    const key = routeKey(documentType, printerId);
    const existing = buckets.get(key);
    if (existing) {
      existing.lineIds.push(line.id);
    } else {
      buckets.set(key, {
        documentType,
        fnbPrinterId: printerId,
        relayDeviceId: printer?.printRelayDeviceId ?? null,
        lineIds: [line.id],
      });
    }
  }

  return { routes: [...buckets.values()], missingPrinter };
}