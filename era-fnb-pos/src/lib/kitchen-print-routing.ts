import { prisma } from "@/lib/prisma";

export type RoutedKitchenPrint = {
  documentType: "KITCHEN_TICKET" | "BAR_TICKET";
  fnbPrinterId: string;
  relayDeviceId: string | null;
  lineIds: string[];
  copies: number;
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

type RouteRow = {
  documentType: string;
  station: string | null;
  categoryId: string | null;
  printerId: string;
  copies: number;
  hallId: string | null;
  deviceId: string | null;
  printer: { printRelayDeviceId: string | null } | null;
};

function documentTypeForStation(station: string): "KITCHEN_TICKET" | "BAR_TICKET" {
  const s = station.trim().toUpperCase();
  if (s === "BAR" || s.startsWith("BAR")) return "BAR_TICKET";
  return "KITCHEN_TICKET";
}

function routeKey(documentType: string, printerId: string) {
  return `${documentType}::${printerId}`;
}

function routeScore(
  route: RouteRow,
  documentType: string,
  station: string,
  categoryId: string | null,
  hallId: string | null,
  deviceId: string | null,
): number {
  if (route.documentType && route.documentType.toUpperCase() !== documentType) return 0;
  if (route.station && route.station.toUpperCase() !== station.toUpperCase()) return 0;
  if (route.categoryId && route.categoryId !== categoryId) return 0;
  if (route.hallId && route.hallId !== hallId) return 0;
  if (route.deviceId && route.deviceId !== deviceId) return 0;
  let score = 1;
  if (route.station) score += 2;
  if (route.categoryId) score += 2;
  if (route.hallId) score += 4;
  if (route.deviceId) score += 8;
  return score;
}

function pickRoute(
  routes: RouteRow[],
  documentType: string,
  station: string,
  categoryId: string | null,
  hallId: string | null,
  deviceId: string | null,
): RouteRow | null {
  let best = 0;
  let picked: RouteRow | null = null;
  for (const route of routes) {
    const score = routeScore(route, documentType, station, categoryId, hallId, deviceId);
    if (score > best) {
      best = score;
      picked = route;
    } else if (score === best && score > 0 && picked && route.copies > picked.copies) {
      picked = route;
    }
  }
  return picked;
}

/** One print job per printer per fire batch (spec §23.3.4). Honours route copies. */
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
    const match = pickRoute(
      routes,
      documentType,
      station,
      categoryId,
      input.hallId,
      input.deviceId,
    );
    const printerId = match?.printerId ?? defaultKitchen?.id ?? null;
    if (!printerId) {
      missingPrinter = true;
      continue;
    }
    const printer = printers.find((p) => p.id === printerId) ?? match?.printer ?? defaultKitchen;
    const copies = Math.max(1, match?.copies ?? 1);
    const key = routeKey(documentType, printerId);
    const existing = buckets.get(key);
    if (existing) {
      existing.lineIds.push(line.id);
      if (copies > existing.copies) existing.copies = copies;
    } else {
      buckets.set(key, {
        documentType,
        fnbPrinterId: printerId,
        relayDeviceId: printer?.printRelayDeviceId ?? null,
        lineIds: [line.id],
        copies,
      });
    }
  }

  return { routes: [...buckets.values()], missingPrinter };
}
