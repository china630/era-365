/**
 * Saved-result correction against the real distributor (not mocked).
 * A PUBLISHED edit must change LabResult even though listCandidateOrders skips that status.
 */

type ResultRow = {
  id: string;
  organizationId: string;
  labOrderItemId: string;
  code: string;
  value: string;
  valueRaw?: string | null;
  unit?: string | null;
  refMin?: string | null;
  refMax?: string | null;
  normTextEn?: string | null;
  normTextRu?: string | null;
  normTextAz?: string | null;
  flag?: string;
  entrySource?: string | null;
  rawResultId?: string | null;
  enteredByUserId?: string | null;
};

type RawRow = {
  id: string;
  organizationId: string;
  patientRefId: string | null;
  source: string;
  deviceCode: string;
  valueRaw: string;
  labOrderIdHint?: string | null;
  analyteCode?: string | null;
  unitRaw?: string | null;
  distState: string;
  distReason?: string | null;
  labResultId?: string | null;
  conflictLabResultId?: string | null;
  supersededAt?: Date | null;
  supersededById?: string | null;
  supersedesId?: string | null;
  originRawResultId?: string | null;
  dedupeKey?: string;
  lisDeviceId?: string | null;
  deviceName?: string | null;
  observedAt?: Date;
  receivedAt?: Date;
  editedByUserId?: string | null;
  editedAt?: Date | null;
  editReason?: string | null;
  enteredByUserId?: string | null;
  distributedAt?: Date | null;
  valueNorm?: string | null;
  unitConverted?: boolean;
};

type OrderItem = {
  id: string;
  sortOrder: number;
  serviceCode: string;
  diagnosticService: {
    id: string;
    code: string;
    analytes: Array<{
      code: string;
      valueOptions: Array<{ code: string; sortOrder: number }>;
      refMin?: string | null;
      refMax?: string | null;
      boundKind?: string | null;
    }>;
    modality: null;
  } | null;
};

type OrderRow = {
  id: string;
  organizationId: string;
  patientRefId: string;
  status: string;
  testCode: string;
  resultJson: string | null;
  patientRef: { id: string; sex: string | null };
  items: OrderItem[];
};

type Mem = {
  seq: number;
  orders: OrderRow[];
  results: ResultRow[];
  raws: RawRow[];
  patients: Array<{ id: string; organizationId: string }>;
};

function buildMemoryPrisma() {
  const state: Mem = { seq: 1, orders: [], results: [], raws: [], patients: [] };
  const nid = (prefix: string) => {
    state.seq += 1;
    return `${prefix}-${state.seq}`;
  };
  const copy = <T>(row: T): T => ({ ...row });

  function match(row: Record<string, unknown>, where: Record<string, unknown> | undefined): boolean {
    if (!where) return true;
    for (const [key, expected] of Object.entries(where)) {
      if (expected && typeof expected === "object" && "in" in (expected as object)) {
        const list = (expected as { in: unknown[] }).in;
        if (!list.includes(row[key])) return false;
        continue;
      }
      if (row[key] !== expected) return false;
    }
    return true;
  }

  function hydrate(order: OrderRow) {
    return {
      ...order,
      patientRef: { ...order.patientRef },
      items: order.items.map((item) => ({
        ...item,
        diagnosticService: item.diagnosticService
          ? {
              ...item.diagnosticService,
              analytes: item.diagnosticService.analytes.map((analyte) => ({
                ...analyte,
                valueOptions: [...analyte.valueOptions],
              })),
            }
          : null,
        results: state.results
          .filter((row) => row.labOrderItemId === item.id)
          .map((row) => copy(row)),
      })),
    };
  }

  const prisma = {
    __state: state,
    __reset() {
      state.seq = 1;
      state.orders.length = 0;
      state.results.length = 0;
      state.raws.length = 0;
      state.patients.length = 0;
    },
    $executeRaw: async () => 0,
    $transaction: async (arg: unknown) => {
      if (typeof arg === "function") return (arg as (tx: typeof prisma) => unknown)(prisma);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    },
    patientRef: {
      async findFirst({ where }: { where?: { id?: string } }) {
        const hit = state.patients.find((row) => !where?.id || row.id === where.id);
        return hit ? { id: hit.id } : null;
      },
    },
    labOrder: {
      async findUnique({ where }: { where: { id: string } }) {
        const order = state.orders.find((row) => row.id === where.id);
        return order ? hydrate(order) : null;
      },
      async findUniqueOrThrow({ where }: { where: { id: string } }) {
        const order = state.orders.find((row) => row.id === where.id);
        if (!order) throw new Error(`missing order ${where.id}`);
        return hydrate(order);
      },
      async findFirst({ where }: { where?: Record<string, unknown> }) {
        const order = state.orders.find((row) => match(row as unknown as Record<string, unknown>, where));
        return order ? hydrate(order) : null;
      },
      async findMany({ where }: { where?: Record<string, unknown> }) {
        return state.orders
          .filter((row) => match(row as unknown as Record<string, unknown>, where))
          .map((row) => hydrate(row));
      },
      async update({ where, data }: { where: { id: string }; data: { status?: string; resultJson?: string } }) {
        const order = state.orders.find((row) => row.id === where.id);
        if (!order) throw new Error(`missing order ${where.id}`);
        if (data.status) order.status = data.status;
        if ("resultJson" in data && data.resultJson !== undefined) order.resultJson = data.resultJson;
        return hydrate(order);
      },
    },
    labOrderItem: {
      async create() {
        throw new Error("unexpected labOrderItem.create");
      },
    },
    labResult: {
      async findMany({ where }: { where?: { labOrderItem?: { labOrderId?: string } } }) {
        const orderId = where?.labOrderItem?.labOrderId;
        const itemIds = new Set(
          state.orders
            .filter((order) => !orderId || order.id === orderId)
            .flatMap((order) => order.items.map((item) => item.id)),
        );
        return state.results.filter((row) => itemIds.has(row.labOrderItemId)).map((row) => copy(row));
      },
      async findUnique({
        where,
      }: {
        where: { id?: string; labOrderItemId_code?: { labOrderItemId: string; code: string } };
      }) {
        if (where.labOrderItemId_code) {
          const { labOrderItemId, code } = where.labOrderItemId_code;
          const row = state.results.find(
            (item) => item.labOrderItemId === labOrderItemId && item.code === code,
          );
          return row ? copy(row) : null;
        }
        const row = state.results.find((item) => item.id === where.id);
        return row ? copy(row) : null;
      },
      async update({ where, data }: { where: { id: string }; data: Partial<ResultRow> }) {
        const row = state.results.find((item) => item.id === where.id);
        if (!row) throw new Error(`missing result ${where.id}`);
        Object.assign(row, data);
        return copy(row);
      },
      async create({ data }: { data: Omit<ResultRow, "id"> & { id?: string } }) {
        const row: ResultRow = { id: data.id ?? nid("lr"), ...data };
        state.results.push(row);
        return copy(row);
      },
      async upsert({
        where,
        create,
        update,
      }: {
        where: { labOrderItemId_code: { labOrderItemId: string; code: string } };
        create: Omit<ResultRow, "id"> & { id?: string };
        update: Partial<ResultRow>;
      }) {
        const { labOrderItemId, code } = where.labOrderItemId_code;
        let row = state.results.find((item) => item.labOrderItemId === labOrderItemId && item.code === code);
        if (!row) {
          row = { id: nid("lr"), ...create, labOrderItemId, code };
          state.results.push(row);
        } else {
          for (const [key, value] of Object.entries(update)) {
            if (value !== undefined) (row as Record<string, unknown>)[key] = value;
          }
        }
        return copy(row);
      },
    },
    labRawResult: {
      async findFirst({ where }: { where?: Record<string, unknown> }) {
        const rows = state.raws.filter((row) => match(row as unknown as Record<string, unknown>, where));
        rows.sort((a, b) => (b.receivedAt?.getTime() ?? 0) - (a.receivedAt?.getTime() ?? 0));
        return rows[0] ? copy(rows[0]) : null;
      },
      async findMany({ where }: { where?: Record<string, unknown> }) {
        return state.raws
          .filter((row) => match(row as unknown as Record<string, unknown>, where))
          .map((row) => copy(row));
      },
      async findUnique({ where }: { where: { dedupeKey?: string; id?: string } }) {
        const row = state.raws.find(
          (item) =>
            (where.dedupeKey != null && item.dedupeKey === where.dedupeKey) ||
            (where.id != null && item.id === where.id),
        );
        return row ? copy(row) : null;
      },
      async create({ data }: { data: Omit<RawRow, "id" | "distState"> & { id?: string; distState?: string } }) {
        const row: RawRow = {
          id: data.id ?? nid("raw"),
          distState: data.distState ?? "PENDING",
          receivedAt: new Date(),
          ...data,
        };
        state.raws.push(row);
        return copy(row);
      },
      async update({ where, data }: { where: { id: string }; data: Partial<RawRow> }) {
        const row = state.raws.find((item) => item.id === where.id);
        if (!row) throw new Error(`missing raw ${where.id}`);
        for (const [key, value] of Object.entries(data)) {
          if (value !== undefined) (row as Record<string, unknown>)[key] = value;
        }
        return copy(row);
      },
    },
    labDistributionJob: {
      async create({ data }: { data: Record<string, unknown> }) {
        return { id: nid("job"), ...data };
      },
      async findMany() {
        return [];
      },
      async update() {
        return {};
      },
    },
  };
  return prisma;
}

jest.mock("@/lib/prisma", () => ({ prisma: buildMemoryPrisma() }));
jest.mock("@/lib/satellite-audit", () => ({
  recordClinicAudit: jest.fn(async () => undefined),
}));

import { prisma } from "@/lib/prisma";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { applyRawToItem } from "@/domain/lab/lab-apply-raw.service";
import { distributeForPatient } from "@/domain/lab/lab-distributor.service";
import {
  appendRawResultVersion,
  applyManualBoardResults,
  correctLabOrderResultsViaBuffer,
  LabResultNotUpdatedError,
} from "@/domain/lab/lab-raw-results.service";

const memPrisma = prisma as unknown as ReturnType<typeof buildMemoryPrisma>;
const audit = recordClinicAudit as jest.Mock;

function seedPublished(value = "10") {
  memPrisma.__state.patients.push({ id: "p-1", organizationId: "test-org" });
  memPrisma.__state.orders.push({
    id: "lo-1",
    organizationId: "test-org",
    patientRefId: "p-1",
    status: "PUBLISHED",
    testCode: "CBC",
    resultJson: JSON.stringify([{ code: "HGB", value }]),
    patientRef: { id: "p-1", sex: null },
    items: [
      {
        id: "item-1",
        sortOrder: 0,
        serviceCode: "CBC",
        diagnosticService: {
          id: "svc-1",
          code: "CBC",
          analytes: [
            { code: "HGB", valueOptions: [] },
            { code: "WBC", valueOptions: [] },
          ],
          modality: null,
        },
      },
    ],
  });
  memPrisma.__state.results.push(
    {
      id: "lr-1",
      organizationId: "test-org",
      labOrderItemId: "item-1",
      code: "HGB",
      value,
      unit: "g/dL",
      flag: "NORMAL",
    },
    {
      id: "lr-2",
      organizationId: "test-org",
      labOrderItemId: "item-1",
      code: "WBC",
      value: "5.0",
      unit: "10^9/L",
      flag: "NORMAL",
    },
  );
}

describe("saved lab result correction", () => {
  beforeEach(() => {
    memPrisma.__reset();
    audit.mockClear();
    seedPublished("10");
  });

  it("updates a PUBLISHED LabResult and records an audit row", async () => {
    const corrected = await correctLabOrderResultsViaBuffer({
      organizationId: "test-org",
      orderId: "lo-1",
      patientRefId: "p-1",
      editedByUserId: "user-1",
      lines: [{ code: "HGB", value: "11", unit: "g/dL", editReason: "typo" }],
    });

    expect(corrected.written.savedCodes).toEqual(["HGB"]);
    expect(memPrisma.__state.results.find((row) => row.code === "HGB")?.value).toBe("11");
    expect(memPrisma.__state.results.find((row) => row.code === "WBC")?.value).toBe("5.0");
    const storedJson = JSON.parse(memPrisma.__state.orders[0]?.resultJson ?? "[]") as Array<{
      code: string;
      value: string;
    }>;
    expect(storedJson.map((line) => line.code).sort()).toEqual(["HGB", "WBC"]);
    expect(memPrisma.__state.orders[0]?.status).toBe("PUBLISHED");
    const raw = memPrisma.__state.raws.find((row) => row.valueRaw === "11");
    expect(raw?.distState).toBe("DISTRIBUTED");
    expect(raw?.labResultId).toBe("lr-1");
    expect(audit).toHaveBeenCalledWith(
      { userId: "user-1" },
      "LabResult",
      "lr-1",
      "lab_result_corrected",
      expect.objectContaining({
        old: "10",
        new: "11",
        reason: "typo",
        editedByUserId: "user-1",
        orderId: "lo-1",
      }),
    );
  });

  it("rejects a save that does not change the stored value", async () => {
    await expect(
      correctLabOrderResultsViaBuffer({
        organizationId: "test-org",
        orderId: "lo-1",
        patientRefId: "p-1",
        editedByUserId: "user-1",
        lines: [{ code: "HGB", value: "10" }],
      }),
    ).rejects.toBeInstanceOf(LabResultNotUpdatedError);
    expect(memPrisma.__state.results[0]?.value).toBe("10");
    expect(audit).not.toHaveBeenCalledWith(
      expect.anything(),
      "LabResult",
      expect.anything(),
      "lab_result_corrected",
      expect.anything(),
    );
  });

  it("recomputes CRITICAL to NORMAL when a published value moves into range", async () => {
    const analyte = memPrisma.__state.orders[0]?.items[0]?.diagnosticService?.analytes.find(
      (row) => row.code === "HGB",
    );
    if (!analyte) throw new Error("HGB analyte missing");
    analyte.refMin = "12";
    analyte.refMax = "16";
    analyte.boundKind = "INTERVAL";
    const before = memPrisma.__state.results.find((row) => row.code === "HGB");
    if (!before) throw new Error("HGB result missing");
    before.value = "4";
    before.flag = "CRITICAL";

    await correctLabOrderResultsViaBuffer({
      organizationId: "test-org",
      orderId: "lo-1",
      patientRefId: "p-1",
      editedByUserId: "user-1",
      lines: [{ code: "HGB", value: "14", unit: "g/dL", editReason: "typo" }],
    });

    const saved = memPrisma.__state.results.find((row) => row.code === "HGB");
    expect(saved?.value).toBe("14");
    expect(saved?.flag).toBe("NORMAL");
    const storedJson = JSON.parse(memPrisma.__state.orders[0]?.resultJson ?? "[]") as Array<{
      code: string;
      flag?: string;
    }>;
    expect(storedJson.find((line) => line.code === "HGB")?.flag).toBe("NORMAL");
    expect(memPrisma.__state.orders[0]?.status).toBe("PUBLISHED");
  });

  it("applies a patient-board MANUAL edit onto LabResult", async () => {
    const saved = await applyManualBoardResults({
      organizationId: "test-org",
      labOrderId: "lo-1",
      editedByUserId: "user-2",
      lines: [{ code: "HGB", value: "8.2", unit: "g/dL" }],
    });

    expect(saved.accepted).toBe(1);
    expect(memPrisma.__state.results[0]?.value).toBe("8.2");
    expect(memPrisma.__state.orders[0]?.status).toBe("PUBLISHED");
    expect(audit).toHaveBeenCalledWith(
      { userId: "user-2" },
      "LabResult",
      "lr-1",
      "lab_result_corrected",
      expect.objectContaining({ old: "10", new: "8.2", reason: "manual_board" }),
    );
  });

  it("keeps a device value that differs as CONFLICT", async () => {
    memPrisma.__state.raws.push({
      id: "raw-device",
      organizationId: "test-org",
      patientRefId: "p-1",
      source: "INSTRUMENT",
      deviceCode: "HGB",
      valueRaw: "99",
      distState: "PENDING",
      supersededAt: null,
      lisDeviceId: "dev-1",
    });

    const applied = await applyRawToItem(memPrisma as never, {
      organizationId: "test-org",
      raw: {
        id: "raw-device",
        valueRaw: "99",
        valueNorm: "99",
        unitRaw: "g/dL",
        source: "INSTRUMENT",
        lisDeviceId: "dev-1",
        enteredByUserId: null,
        observedAt: new Date("2026-12-07T06:00:00Z"),
      },
      labOrderItemId: "item-1",
      analyteCode: "HGB",
    });

    expect(applied.outcome).toBe("conflict");
    expect(memPrisma.__state.results.find((row) => row.code === "HGB")?.value).toBe("10");
    expect(memPrisma.__state.raws.find((row) => row.id === "raw-device")?.distState).toBe("CONFLICT");
  });

  it("lets a MANUAL distributor row replace a different LabResult", async () => {
    memPrisma.__state.raws.push({
      id: "raw-manual",
      organizationId: "test-org",
      patientRefId: "p-1",
      source: "MANUAL",
      deviceCode: "HGB",
      valueRaw: "12",
      distState: "PENDING",
      supersededAt: null,
    });

    const applied = await applyRawToItem(memPrisma as never, {
      organizationId: "test-org",
      raw: {
        id: "raw-manual",
        valueRaw: "12",
        valueNorm: "12",
        unitRaw: "g/dL",
        source: "MANUAL",
        lisDeviceId: null,
        enteredByUserId: "user-1",
        observedAt: new Date("2026-12-07T06:00:00Z"),
      },
      labOrderItemId: "item-1",
      analyteCode: "HGB",
    });

    expect(applied.outcome).toBe("updated");
    expect(memPrisma.__state.results.find((row) => row.code === "HGB")?.value).toBe("12");
    expect(memPrisma.__state.raws.find((row) => row.id === "raw-manual")?.distState).toBe("DISTRIBUTED");
  });

  it("does not let the distributor overwrite a published LabResult", async () => {
    memPrisma.__state.raws.push({
      id: "raw-pending",
      organizationId: "test-org",
      patientRefId: "p-1",
      source: "INSTRUMENT",
      deviceCode: "HGB",
      valueRaw: "99",
      distState: "PENDING",
      supersededAt: null,
      lisDeviceId: null,
      observedAt: new Date("2026-12-07T06:00:00Z"),
      receivedAt: new Date("2026-12-07T06:00:00Z"),
    });

    await distributeForPatient("test-org", "p-1");

    expect(memPrisma.__state.results[0]?.value).toBe("10");
    expect(memPrisma.__state.orders[0]?.status).toBe("PUBLISHED");
    expect(memPrisma.__state.raws.find((row) => row.id === "raw-pending")?.distState).toBe("UNRECOGNIZED");
  });

  it("does not skip a same-value amend on another order of the same patient", async () => {
    memPrisma.__state.raws.push({
      id: "raw-a",
      organizationId: "test-org",
      patientRefId: "p-1",
      source: "MANUAL",
      deviceCode: "HGB",
      valueRaw: "11",
      labOrderIdHint: "lo-a",
      distState: "DISTRIBUTED",
      supersededAt: null,
      receivedAt: new Date("2026-12-07T05:00:00Z"),
    });

    const appended = await appendRawResultVersion({
      organizationId: "test-org",
      patientRefId: "p-1",
      deviceCode: "HGB",
      valueRaw: "11",
      editedByUserId: "user-1",
      labOrderIdHint: "lo-b",
      appliedLabResultId: "lr-b",
    });

    expect(appended.duplicate).toBe(false);
    expect(memPrisma.__state.raws.some((row) => row.labOrderIdHint === "lo-b" && row.valueRaw === "11")).toBe(
      true,
    );
  });
});
