import { expandCatalogV10 } from "@/lib/auth/hotel-permission-rename";
import {
  computeSlaBreached,
  isStoragePhotoKey,
  mapHkStatusToUnified,
  mapUnifiedToHk,
  mapUnifiedToWo,
  mapWoStatusToUnified,
  missingRequiredItems,
} from "@/lib/services/hotel-service-task-rules";

const ORG = "11111111-1111-4111-8111-111111111111";
const FILE = "22222222-2222-4222-8222-222222222222";
const PHOTO = `attachments/${ORG}/${FILE}.jpg`;

type Row = Record<string, unknown> & { id: string };
type Mem = { hk: Row[]; wo: Row[]; tasks: Row[]; templates: Row[]; maids: Row[] };

jest.mock("@/lib/prisma", () => {
  const matches = (row: Row, where: Record<string, unknown> | undefined): boolean => {
    if (!where) return true;
    for (const [key, value] of Object.entries(where)) {
      if (value === undefined) continue;
      if (key === "OR" && Array.isArray(value)) {
        if (!value.some((clause) => matches(row, clause as Record<string, unknown>))) return false;
        continue;
      }
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const clause = value as { in?: unknown[]; not?: unknown; lt?: Date };
        if (clause.in) {
          if (!clause.in.includes(row[key])) return false;
          continue;
        }
        if ("not" in clause) {
          if (row[key] === clause.not) return false;
          continue;
        }
        if (clause.lt instanceof Date) {
          const current = row[key] ? new Date(String(row[key])) : null;
          if (!current || !(current < clause.lt)) return false;
          continue;
        }
      }
      if (row[key] !== value) return false;
    }
    return true;
  };
  const rows: Mem = { hk: [], wo: [], tasks: [], templates: [], maids: [] };
  (globalThis as { __serviceTaskMem?: Mem }).__serviceTaskMem = rows;
  const templateOf = (row: Row) => {
    if (!row.templateId) return null;
    const template = rows.templates.find((item) => item.id === row.templateId);
    return template ? { items: template.items } : null;
  };
  const table = (name: keyof Mem) => ({
    async findMany({ where }: { where?: Record<string, unknown> } = {}) {
      return rows[name].filter((row) => matches(row, where)).map((row) => ({ ...row }));
    },
    async findFirst({ where }: { where?: Record<string, unknown> } = {}) {
      const found = rows[name].find((row) => matches(row, where));
      return found ? { ...found, template: templateOf(found) } : null;
    },
    async findUnique({ where }: { where: { id: string } }) {
      const found = rows[name].find((row) => row.id === where.id);
      return found ? { ...found } : null;
    },
    async create({ data }: { data: Row }) {
      if (name === "tasks") {
        if (data.legacyHousekeepingTaskId && rows.tasks.some((row) => row.legacyHousekeepingTaskId === data.legacyHousekeepingTaskId)) {
          throw { code: "P2002" };
        }
        if (data.legacyWorkOrderId && rows.tasks.some((row) => row.legacyWorkOrderId === data.legacyWorkOrderId)) {
          throw { code: "P2002" };
        }
      }
      const row = { createdAt: new Date(), updatedAt: new Date(), ...data, id: data.id ?? `${name}-${rows[name].length + 1}` };
      rows[name].push(row);
      return { ...row, template: templateOf(row) };
    },
    async update({ where, data }: { where: { id: string }; data: Record<string, unknown> }) {
      const found = rows[name].find((row) => row.id === where.id);
      if (!found) throw new Error("missing");
      Object.assign(found, data, { updatedAt: new Date() });
      return { ...found, template: templateOf(found) };
    },
    async updateMany({ where, data }: { where?: Record<string, unknown>; data: Record<string, unknown> }) {
      let count = 0;
      for (const row of rows[name]) {
        if (matches(row, where)) {
          Object.assign(row, data);
          count += 1;
        }
      }
      return { count };
    },
  });
  return {
    prisma: {
      housekeepingTask: table("hk"),
      maintenanceWorkOrder: table("wo"),
      hotelServiceTask: table("tasks"),
      hotelTaskChecklistTemplate: table("templates"),
      housekeeper: table("maids"),
    },
  };
});

jest.mock("@/lib/satellite-audit", () => ({
  recordHotelAudit: jest.fn(async () => undefined),
}));

import { recordHotelAudit } from "@/lib/satellite-audit";
import {
  addServiceTaskPhoto,
  createChecklistTemplate,
  createServiceTask,
  ServiceTaskError,
  setChecklistItem,
  setServiceTaskStatus,
  syncLegacyServiceTasks,
} from "@/lib/services/hotel-service-tasks.service";

const ctx = { userId: "staff-1" };

function mem(): Mem {
  return (globalThis as { __serviceTaskMem: Mem }).__serviceTaskMem;
}

describe("hotel service task rules", () => {
  it("maps legacy statuses and blocks an open required item", () => {
    expect(mapHkStatusToUnified("PENDING")).toBe("OPEN");
    expect(mapHkStatusToUnified("DONE")).toBe("COMPLETED");
    expect(mapUnifiedToHk("CANCELLED")).toBe("DONE");
    expect(mapWoStatusToUnified("CANCELLED")).toBe("CANCELLED");
    expect(mapUnifiedToWo("COMPLETED")).toBe("DONE");
    expect(missingRequiredItems([{ id: "bed", label: "Bed", required: true }], {})).toEqual(["bed"]);
    expect(
      computeSlaBreached({
        status: "OPEN",
        dueAt: new Date("2026-12-11T08:00:00.000Z"),
        completedAt: null,
        now: new Date("2026-12-11T09:00:00.000Z"),
      }),
    ).toBe(true);
    expect(computeSlaBreached({ status: "CANCELLED", dueAt: new Date(), completedAt: null })).toBe(false);
  });

  it("accepts a tenant storage key and rejects raw bytes", () => {
    expect(isStoragePhotoKey(PHOTO, ORG)).toBe(true);
    expect(isStoragePhotoKey(`data:image/jpeg;base64,${FILE}`, ORG)).toBe(false);
    expect(isStoragePhotoKey(`attachments/${ORG}/../${FILE}.jpg`, ORG)).toBe(false);
    expect(isStoragePhotoKey(PHOTO, "33333333-3333-4333-8333-333333333333")).toBe(false);
  });

  it("grants the task engine to housekeeping managers", () => {
    expect(expandCatalogV10(["api:housekeeping.manage"])).toEqual(
      expect.arrayContaining(["api:service_tasks.read", "api:service_tasks.manage"]),
    );
    expect(expandCatalogV10(["api:folio.read"])).not.toContain("api:service_tasks.manage");
  });
});

describe("hotel service task adapter", () => {
  beforeEach(() => {
    const store = mem();
    store.hk.length = 0;
    store.wo.length = 0;
    store.tasks.length = 0;
    store.templates.length = 0;
    store.maids.length = 0;
    jest.mocked(recordHotelAudit).mockClear();
  });

  it("backfills an active housekeeping task once", async () => {
    mem().hk.push({
      id: "hk-1",
      organizationId: ORG,
      roomId: "44444444-4444-4444-8444-444444444444",
      status: "PENDING",
      notes: "Stayover",
      housekeeperId: null,
    });
    const first = await syncLegacyServiceTasks();
    const second = await syncLegacyServiceTasks();
    expect(first.housekeepingCreated).toBe(1);
    expect(second.housekeepingCreated).toBe(0);
    expect(mem().tasks).toHaveLength(1);
    expect(mem().tasks[0]?.legacyHousekeepingTaskId).toBe("hk-1");
  });

  it("refuses completion until required checklist items are marked and audits the close", async () => {
    const template = await createChecklistTemplate(
      {
        organizationId: ORG,
        code: "STAY",
        name: "Stayover",
        taskType: "INSPECTION",
        items: [{ id: "bath", label: "Bath", required: true }],
      },
      ctx,
    );
    const task = await createServiceTask(
      { organizationId: ORG, type: "INSPECTION", title: "Inspect 12", templateId: template.id },
      ctx,
    );
    await expect(setServiceTaskStatus(task.id, "COMPLETED", ctx)).rejects.toMatchObject({
      code: "CHECKLIST_REQUIRED",
    } satisfies Partial<ServiceTaskError>);
    await setChecklistItem(task.id, "bath", true, ctx);
    const closed = await setServiceTaskStatus(task.id, "COMPLETED", ctx);
    expect(closed.status).toBe("COMPLETED");
    expect(jest.mocked(recordHotelAudit).mock.calls.map((call) => call[3])).toEqual(
      expect.arrayContaining(["CREATE", "CHECKLIST", "STATUS"]),
    );
  });

  it("stores a storage key and rejects a data URL", async () => {
    const task = await createServiceTask(
      { organizationId: ORG, type: "GUEST_SERVICE", title: "Towels" },
      ctx,
    );
    await expect(addServiceTaskPhoto(task.id, "data:image/png;base64,aaaa", ctx)).rejects.toMatchObject({
      code: "BAD_PHOTO_KEY",
    });
    const saved = await addServiceTaskPhoto(task.id, PHOTO, ctx);
    expect(saved.photoKeys).toEqual([PHOTO]);
    expect(jest.mocked(recordHotelAudit).mock.calls.some((call) => call[3] === "PHOTO")).toBe(true);
    expect(JSON.stringify(mem().tasks)).not.toContain("base64");
  });

  it("writes a maintenance status back onto the work order", async () => {
    const task = await createServiceTask(
      { organizationId: ORG, type: "MAINTENANCE", title: "Leak" },
      ctx,
    );
    expect(task.legacyWorkOrderId).toBeTruthy();
    await setServiceTaskStatus(task.id, "IN_PROGRESS", ctx);
    expect(mem().wo[0]?.status).toBe("IN_PROGRESS");
  });
});
