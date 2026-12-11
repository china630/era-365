import { prisma } from "@/lib/prisma";
import { isClinicPatientRefCode, normalizePatientRefLookup } from "@/domain/patient/patient-ref-code";

const OPEN_STATUSES = ["ORDERED", "COLLECTED", "IN_PROGRESS", "RESULT_READY", "PUBLISHED"] as const;

export type ManualOption = {
  code: string;
  labelEn: string;
  labelRu: string;
  labelAz: string;
};

export type ManualAnalyte = {
  analyteCode: string;
  serviceCode: string;
  serviceTitleEn: string;
  serviceTitleRu: string;
  serviceTitleAz: string;
  labOrderItemId?: string;
  valueType: "NUMERIC" | "QUALITATIVE";
  unit: string | null;
  refMin: string | null;
  refMax: string | null;
  section: string | null;
  labelEn: string;
  labelRu: string;
  labelAz: string;
  options: ManualOption[];
};

type AnalyteRow = {
  code: string;
  unit: string | null;
  labelEn: string;
  labelRu: string;
  labelAz: string;
  refMin: string | null;
  refMax: string | null;
  section: string | null;
  valueType: string;
  sortOrder: number;
  valueOptions?: Array<ManualOption & { sortOrder: number }>;
};

/** Analyte is manual when no active analyzer code map covers it. */
export function isManualAnalyte(code: string, covered: Set<string>): boolean {
  return !covered.has(code.trim().toUpperCase());
}

function toAnalyte(
  row: AnalyteRow,
  covered: Set<string>,
  service: { code: string; titleEn: string; titleRu: string; titleAz: string },
  labOrderItemId?: string,
): ManualAnalyte | null {
  if (!isManualAnalyte(row.code, covered)) return null;
  const options = [...(row.valueOptions ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((o) => ({ code: o.code, labelEn: o.labelEn, labelRu: o.labelRu, labelAz: o.labelAz }));
  return {
    analyteCode: row.code,
    serviceCode: service.code,
    serviceTitleEn: service.titleEn,
    serviceTitleRu: service.titleRu,
    serviceTitleAz: service.titleAz,
    labOrderItemId,
    valueType: row.valueType === "QUALITATIVE" ? "QUALITATIVE" : "NUMERIC",
    unit: row.unit,
    refMin: row.refMin,
    refMax: row.refMax,
    section: row.section,
    labelEn: row.labelEn,
    labelRu: row.labelRu,
    labelAz: row.labelAz,
    options,
  };
}

const analyteInclude = {
  orderBy: { sortOrder: "asc" as const },
  include: { valueOptions: { orderBy: { sortOrder: "asc" as const } } },
};

async function coveredCodes(organizationId: string): Promise<Set<string>> {
  const maps = await prisma.lisCodeMap.findMany({
    where: { organizationId, device: { active: true } },
    select: { analyteCode: true },
  });
  return new Set(maps.map((m) => m.analyteCode.trim().toUpperCase()));
}

async function catalogPanels(organizationId: string, covered: Set<string>) {
  const services = await prisma.diagnosticService.findMany({
    where: { organizationId, active: true, kind: "lab_panel" },
    include: { analytes: analyteInclude },
    orderBy: { sortOrder: "asc" },
    take: 80,
  });
  return services
    .map((svc) => ({
      serviceCode: svc.code,
      titleEn: svc.titleEn,
      titleRu: svc.titleRu,
      titleAz: svc.titleAz,
      analytes: svc.analytes
        .map((a) =>
          toAnalyte(a, covered, {
            code: svc.code,
            titleEn: svc.titleEn,
            titleRu: svc.titleRu,
            titleAz: svc.titleAz,
          }),
        )
        .filter((a): a is ManualAnalyte => a != null),
    }))
    .filter((p) => p.analytes.length > 0);
}

export async function lookupManualEntry(
  organizationId: string,
  query: { barcode?: string; q?: string },
) {
  const covered = await coveredCodes(organizationId);
  const barcode = (query.barcode ?? "").trim();
  const q = (query.q ?? "").trim();
  const orderInclude = {
    patientRef: { select: { refCode: true } },
    specimens: { select: { id: true, barcode: true }, take: 4 },
    items: {
      include: {
        diagnosticService: { include: { analytes: analyteInclude } },
      },
    },
  };
  let orders: Array<{
    id: string;
    status: string;
    patientRef: { refCode: string } | null;
    specimens: Array<{ id: string; barcode: string }>;
    items: Array<{
      id: string;
      serviceCode: string;
      diagnosticService: {
        code: string;
        titleEn: string;
        titleRu: string;
        titleAz: string;
        analytes: AnalyteRow[];
      } | null;
    }>;
  }> = [];
  if (barcode) {
    const sp = await prisma.labSpecimen.findFirst({
      where: { organizationId, barcode },
      select: { labOrderId: true },
    });
    if (sp) {
      orders = await prisma.labOrder.findMany({
        where: { organizationId, id: sp.labOrderId, status: { in: [...OPEN_STATUSES] } },
        include: orderInclude,
        take: 1,
      });
    }
  } else if (q) {
    const ref = isClinicPatientRefCode(q) || /^\d{1,6}$/.test(q) ? normalizePatientRefLookup(q) : "";
    if (ref && isClinicPatientRefCode(ref)) {
      const patient = await prisma.patientRef.findFirst({
        where: { organizationId, refCode: ref },
        select: { id: true },
      });
      if (patient) {
        orders = await prisma.labOrder.findMany({
          where: { organizationId, patientRefId: patient.id, status: { in: [...OPEN_STATUSES] } },
          include: orderInclude,
          orderBy: { createdAt: "desc" },
          take: 20,
        });
      }
    } else {
      const specimens = await prisma.labSpecimen.findMany({
        where: { organizationId, barcode: { contains: q } },
        select: { labOrderId: true },
        take: 20,
      });
      const ids = [...new Set(specimens.map((s) => s.labOrderId))];
      orders = await prisma.labOrder.findMany({
        where: {
          organizationId,
          status: { in: [...OPEN_STATUSES] },
          OR: [{ id: q }, { id: { in: ids.length ? ids : ["__none__"] } }],
        },
        include: orderInclude,
        take: 20,
      });
    }
  }
  const panels = await catalogPanels(organizationId, covered);
  return {
    orders: orders.map((order) => {
      const manualTests: ManualAnalyte[] = [];
      for (const item of order.items) {
        const svc = item.diagnosticService;
        const service = {
          code: svc?.code ?? item.serviceCode,
          titleEn: svc?.titleEn ?? item.serviceCode,
          titleRu: svc?.titleRu ?? item.serviceCode,
          titleAz: svc?.titleAz ?? item.serviceCode,
        };
        for (const a of svc?.analytes ?? []) {
          const shaped = toAnalyte(a, covered, service, item.id);
          if (shaped) manualTests.push(shaped);
        }
      }
      return {
        labOrderId: order.id,
        orderStatus: order.status,
        patientRef: order.patientRef?.refCode ?? "",
        barcode: order.specimens[0]?.barcode ?? barcode,
        specimenId: order.specimens[0]?.id ?? null,
        manualTests,
      };
    }),
    panels,
  };
}

export async function patientLabels(organizationId: string, refs: string[]) {
  const codes = [...new Set(refs.map((r) => normalizePatientRefLookup(r)).filter((r) => isClinicPatientRefCode(r)))].slice(
    0,
    40,
  );
  if (codes.length === 0) return { items: [] as Array<{ ref: string; fullName: string }> };
  const rows = await prisma.patientRef.findMany({
    where: { organizationId, refCode: { in: codes } },
    select: { refCode: true, fullName: true },
  });
  return { items: rows.map((r) => ({ ref: r.refCode, fullName: r.fullName })) };
}
