/** How one BOM line is counted when several tests share a collection. */

export type ServiceConsumableBasis = "PER_SERVICE" | "PER_COLLECTION";

export type ResolvedBomLine = {
  serviceId: string;
  sku: string;
  qty: number;
  basis: string;
};

export type PlannedConsumableLine = {
  idempotencyKey: string;
  serviceId: string;
  sku: string;
  qty: number;
  basis: ServiceConsumableBasis;
};

function basisOf(value: string | null | undefined): ServiceConsumableBasis {
  return value === "PER_COLLECTION" ? "PER_COLLECTION" : "PER_SERVICE";
}

/**
 * Lab collection. PER_COLLECTION is once per SKU + container inside this specimen.
 * A new specimen id (recollect) is a new set of keys.
 */
export function planLabCollectionLines(input: {
  specimenId: string;
  containerType: string;
  items: Array<{ itemId: string; serviceId: string }>;
  linesByServiceId: ReadonlyMap<string, ResolvedBomLine[]>;
}): PlannedConsumableLine[] {
  const container = input.containerType.trim() || "DEFAULT";
  const seen = new Set<string>();
  const planned: PlannedConsumableLine[] = [];
  for (const item of input.items) {
    const lines = input.linesByServiceId.get(item.serviceId) ?? [];
    for (const line of lines) {
      const sku = line.sku.trim();
      if (!sku || !(line.qty > 0)) continue;
      const basis = basisOf(line.basis);
      if (basis === "PER_COLLECTION") {
        const dedupe = `${container}|${sku}`;
        if (seen.has(dedupe)) continue;
        seen.add(dedupe);
        planned.push({
          idempotencyKey: `clinic-lab:${input.specimenId}:${container}:${sku}`,
          serviceId: item.serviceId,
          sku,
          qty: line.qty,
          basis,
        });
        continue;
      }
      planned.push({
        idempotencyKey: `clinic-lab:${input.specimenId}:${item.itemId}:${sku}`,
        serviceId: item.serviceId,
        sku,
        qty: line.qty,
        basis,
      });
    }
  }
  return planned;
}

/**
 * Diagnostic completion. PER_COLLECTION has no tube, so it dedupes by SKU
 * across the studies completed on this order. PER_SERVICE is one row per study.
 */
export function planDiagnosticCompletionLines(input: {
  labOrderId: string;
  items: Array<{ itemId: string; serviceId: string }>;
  linesByServiceId: ReadonlyMap<string, ResolvedBomLine[]>;
}): PlannedConsumableLine[] {
  const seen = new Set<string>();
  const planned: PlannedConsumableLine[] = [];
  for (const item of input.items) {
    const lines = input.linesByServiceId.get(item.serviceId) ?? [];
    for (const line of lines) {
      const sku = line.sku.trim();
      if (!sku || !(line.qty > 0)) continue;
      const basis = basisOf(line.basis);
      if (basis === "PER_COLLECTION") {
        if (seen.has(sku)) continue;
        seen.add(sku);
        planned.push({
          idempotencyKey: `clinic-dx:${input.labOrderId}:shared:${sku}`,
          serviceId: item.serviceId,
          sku,
          qty: line.qty,
          basis,
        });
        continue;
      }
      planned.push({
        idempotencyKey: `clinic-dx:${input.labOrderId}:${item.itemId}:${sku}`,
        serviceId: item.serviceId,
        sku,
        qty: line.qty,
        basis,
      });
    }
  }
  return planned;
}

/** Visit completion. Empty BOM yields no rows. PER_COLLECTION dedupes by SKU on the visit. */
export function planVisitCompletionLines(input: {
  visitId: string;
  items: Array<{ itemId: string; serviceId: string }>;
  linesByServiceId: ReadonlyMap<string, ResolvedBomLine[]>;
}): PlannedConsumableLine[] {
  const seen = new Set<string>();
  const planned: PlannedConsumableLine[] = [];
  for (const item of input.items) {
    const lines = input.linesByServiceId.get(item.serviceId) ?? [];
    for (const line of lines) {
      const sku = line.sku.trim();
      if (!sku || !(line.qty > 0)) continue;
      const basis = basisOf(line.basis);
      if (basis === "PER_COLLECTION") {
        if (seen.has(sku)) continue;
        seen.add(sku);
        planned.push({
          idempotencyKey: `clinic-visit:${input.visitId}:shared:${sku}`,
          serviceId: item.serviceId,
          sku,
          qty: line.qty,
          basis,
        });
        continue;
      }
      planned.push({
        idempotencyKey: `clinic-visit:${input.visitId}:${item.itemId}:${sku}`,
        serviceId: item.serviceId,
        sku,
        qty: line.qty,
        basis,
      });
    }
  }
  return planned;
}

export function isVisitConsumableService(service: {
  kind?: string | null;
  menuSurface?: string | null;
} | null | undefined): boolean {
  if (!service) return false;
  const surface = (service.menuSurface ?? "").trim().toUpperCase();
  if (surface === "VISIT") return true;
  return (service.kind ?? "").trim() === "visit";
}

export function isLabConsumableService(service: {
  kind?: string | null;
  menuSurface?: string | null;
} | null | undefined): boolean {
  if (!service) return false;
  const surface = (service.menuSurface ?? "").trim().toUpperCase();
  if (surface === "LAB") return true;
  if (surface === "DIAGNOSTIC" || surface === "VISIT") return false;
  const kind = (service.kind ?? "").trim();
  if (kind === "lab_panel") return true;
  if (kind === "imaging" || kind === "functional" || kind === "endoscopy") return false;
  return kind !== "visit" && kind !== "package";
}

export function isDiagnosticConsumableService(service: {
  kind?: string | null;
  menuSurface?: string | null;
} | null | undefined): boolean {
  if (!service) return false;
  const surface = (service.menuSurface ?? "").trim().toUpperCase();
  if (surface === "DIAGNOSTIC") return true;
  if (surface === "LAB" || surface === "VISIT") return false;
  const kind = (service.kind ?? "").trim();
  return kind === "imaging" || kind === "functional" || kind === "endoscopy";
}
