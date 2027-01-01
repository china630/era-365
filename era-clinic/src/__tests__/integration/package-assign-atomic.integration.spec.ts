import { prisma } from "@/lib/prisma";
import { enterRequestTenant } from "@/lib/request-organization";
import { episodeLockProbe } from "@/lib/episode-write-lock";
import { addBakuDays, bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";
import {
  adjustPackageAssign,
  applyPreferredMasseurs,
  assignPackageMenuLines,
  cancelExcessPlannedSessions,
  getPackageAssignSnapshot,
  replacePackageProcedures,
} from "@/domain/sanatorium/package-assign.service";
import { commitPackageAssign } from "@/domain/sanatorium/package-assign-commit.service";
import {
  applyExtraRemovals,
  prescribeExtras,
} from "@/domain/sanatorium/extras-assign.service";
import {
  adjustWriteProbe,
  armPackageAssignWriteFault,
  clearPackageAssignWriteFault,
} from "@/domain/sanatorium/package-assign-write-fault";
import { countOrders, seedClinicEpisode, type SeededClinicEpisode } from "./seed-clinic-episode";

function ymdAt(ymd: string, hour: number): Date {
  return new Date(`${ymd}T${String(hour).padStart(2, "0")}:00:00+04:00`);
}

async function orderRow(episodeId: string, code: string, extra: Record<string, unknown> = {}) {
  const seed = await prisma.clinicalEpisode.findUniqueOrThrow({
    where: { id: episodeId },
    select: { organizationId: true, patientRefId: true },
  });
  return prisma.procedureOrder.create({
    data: {
      organizationId: seed.organizationId,
      patientRefId: seed.patientRefId!,
      clinicalEpisodeId: episodeId,
      procedureCode: code,
      procedureName: code,
      scheduledAt: ymdAt(todayBakuYmd(), 11),
      endsAt: ymdAt(todayBakuYmd(), 12),
      status: "SCHEDULED",
      inPackage: true,
      packageQuotaCode: code,
      amountNet: 0,
      ...extra,
    },
  });
}

afterEach(() => {
  clearPackageAssignWriteFault();
  adjustWriteProbe.beforeUpdate = null;
  episodeLockProbe.afterLock = null;
});

describe("package assign atomic commit", () => {
  it("rolls back procedure rows when the visit write fails after them", async () => {
    const seed = await seedClinicEpisode();
    armPackageAssignWriteFault(1);
    await expect(
      assignPackageMenuLines(seed.episodeId, [
        { procedureCode: seed.openCode, qty: 1 },
        { procedureCode: seed.visitCode, qty: 1 },
      ]),
    ).rejects.toThrow(/INJECTED_WRITE_FAULT/);
    expect(await countOrders(seed.episodeId)).toBe(0);
    expect(await prisma.visit.count({ where: { clinicalEpisodeId: seed.episodeId } })).toBe(0);
  });

  it("retries a failed assign without duplicating rows", async () => {
    const seed = await seedClinicEpisode();
    armPackageAssignWriteFault(0);
    await expect(
      assignPackageMenuLines(seed.episodeId, [{ procedureCode: seed.openCode, qty: 1 }]),
    ).rejects.toThrow(/INJECTED_WRITE_FAULT/);
    expect(await countOrders(seed.episodeId, seed.openCode)).toBe(0);
    clearPackageAssignWriteFault();
    await assignPackageMenuLines(seed.episodeId, [{ procedureCode: seed.openCode, qty: 1 }]);
    expect(await countOrders(seed.episodeId, seed.openCode)).toBe(1);
  });

  it("serializes two commits so quota is not oversold", async () => {
    const seed = await seedClinicEpisode({ quotaTotal: 1 });
    const line = [{ procedureCode: seed.openCode, qty: 1 }];
    const settled = await Promise.allSettled([
      commitPackageAssign(seed.episodeId, { lines: line }),
      commitPackageAssign(seed.episodeId, { lines: line }),
    ]);
    for (const row of settled) {
      if (row.status === "rejected") {
        expect(String(row.reason)).not.toMatch(/No record was found/i);
      }
    }
    const live = await prisma.procedureOrder.count({
      where: {
        clinicalEpisodeId: seed.episodeId,
        procedureCode: seed.openCode,
        status: { notIn: ["CANCELLED"] },
      },
    });
    expect(live).toBeLessThanOrEqual(1);
    const balance = await prisma.programProcedureBalance.findFirstOrThrow({
      where: { instanceId: seed.instanceId, procedureCode: seed.openCode },
    });
    expect(balance.quotaUsed).toBeLessThanOrEqual(1);
  });

  it("does not delete existing rows when another caller reads the card during save", async () => {
    const seed = await seedClinicEpisode();
    const legacy = await orderRow(seed.episodeId, seed.fixedCode, {
      status: "PROPOSED",
      resourceId: null,
      schedulingMode: "FIXED",
    });
    let seenDuringSave = -1;
    episodeLockProbe.afterLock = async () => {
      enterRequestTenant(seed.organizationId);
      seenDuringSave = await countOrders(seed.episodeId, seed.fixedCode);
      await getPackageAssignSnapshot(seed.episodeId);
    };
    await commitPackageAssign(seed.episodeId, {
      lines: [{ procedureCode: seed.openCode, qty: 1 }],
    });
    expect(seenDuringSave).toBe(1);
    const still = await prisma.procedureOrder.findUnique({ where: { id: legacy.id } });
    expect(still?.status).toBe("PROPOSED");
    expect(still?.resourceId).toBeNull();
  });

  it("keeps checkout-morning hold PROPOSED when seating fails before checkout", async () => {
    const seed = await seedClinicEpisode({ withCabin: false });
    const result = await assignPackageMenuLines(seed.episodeId, [
      { procedureCode: seed.fixedCode, qty: 1 },
    ]);
    // No cabin → placement miss; row stays for checkout-morning ask (not quota unplaced).
    expect(result.unplaced?.some((row) => row.procedureCode === seed.fixedCode)).toBeFalsy();
    expect(await countOrders(seed.episodeId, seed.fixedCode)).toBe(1);
    const held = await prisma.procedureOrder.findFirst({
      where: { clinicalEpisodeId: seed.episodeId, procedureCode: seed.fixedCode },
    });
    expect(held?.status).toBe("PROPOSED");
    expect(held?.cancelReason).toBe("await_checkout_morning");
    expect(held?.resourceId).toBeNull();
  });

  it("keeps the old masseur when the new one has no slot", async () => {
    const seed = await seedClinicEpisode();
    const today = todayBakuYmd();
    const start = ymdAt(today, 11);
    const end = ymdAt(today, 12);
    const movable = await orderRow(seed.episodeId, seed.fixedCode, {
      procedureTypeId: seed.fixedTypeId,
      resourceId: seed.cabinId,
      preferredPractitionerId: seed.masseurAId,
      schedulingMode: "FIXED",
      manuallyAdjusted: false,
    });
    await prisma.resourceBooking.create({
      data: {
        organizationId: seed.organizationId,
        resourceId: seed.cabinId,
        procedureOrderId: movable.id,
        practitionerId: seed.masseurAId,
        startsAt: start,
        endsAt: end,
      },
    });
    const manual = await orderRow(seed.episodeId, seed.fixedCode, {
      procedureTypeId: seed.fixedTypeId,
      preferredPractitionerId: seed.masseurAId,
      manuallyAdjusted: true,
      scheduledAt: ymdAt(today, 15),
      endsAt: ymdAt(today, 16),
    });
    const past = await orderRow(seed.episodeId, seed.fixedCode, {
      procedureTypeId: seed.fixedTypeId,
      preferredPractitionerId: seed.masseurAId,
      scheduledAt: ymdAt(addBakuDays(today, -1), 11),
      endsAt: ymdAt(addBakuDays(today, -1), 12),
    });
    for (let day = 0; day < 21; day += 1) {
      const ymd = addBakuDays(today, day);
      await prisma.resourceBooking.create({
        data: {
          organizationId: seed.organizationId,
          resourceId: seed.cabinId,
          startsAt: ymdAt(ymd, 8),
          endsAt: ymdAt(ymd, 20),
        },
      });
    }
    const applied = await applyPreferredMasseurs(seed.episodeId, [
      { procedureCode: seed.fixedCode, practitionerId: seed.masseurBId },
    ]);
    const moved = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: movable.id } });
    expect(moved.preferredPractitionerId).toBe(seed.masseurAId);
    expect(moved.resourceId).toBe(seed.cabinId);
    expect(moved.status).toBe("SCHEDULED");
    const manualRow = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: manual.id } });
    expect(manualRow.preferredPractitionerId).toBe(seed.masseurAId);
    expect(manualRow.manuallyAdjusted).toBe(true);
    const pastRow = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: past.id } });
    expect(pastRow.preferredPractitionerId).toBe(seed.masseurAId);
    expect(applied.unmoved.map((row) => row.orderId).sort()).toEqual(
      [movable.id, manual.id, past.id].sort(),
    );
    expect(applied.unmoved.find((row) => row.orderId === manual.id)?.reason).toBe("manually_adjusted");
    expect(applied.unmoved.find((row) => row.orderId === past.id)?.reason).toBe("past");
  });

  it("rolls back every extra line when a later write fails", async () => {
    for (const route of ["PLAN_BEFORE_PAY", "HOLD_UNTIL_PAY"] as const) {
      const seed = await seedClinicEpisode({ extraProcedureRoute: route });
      armPackageAssignWriteFault(1);
      await expect(
        prescribeExtras(
          seed.episodeId,
          [{ procedureCode: seed.extraCode, qty: 2 }],
          "actor-it",
        ),
      ).rejects.toThrow(/INJECTED_WRITE_FAULT/);
      expect(await countOrders(seed.episodeId, seed.extraCode)).toBe(0);
      expect(
        await prisma.procedureOrder.count({
          where: { clinicalEpisodeId: seed.episodeId, status: "PENDING_PAY" },
        }),
      ).toBe(0);
      clearPackageAssignWriteFault();
    }
  });

  it("deletes a lab extra by order id and leaves the other row", async () => {
    const seed = await seedClinicEpisode();
    const first = await prisma.labOrder.create({
      data: {
        organizationId: seed.organizationId,
        patientRefId: seed.patientRefId,
        clinicalEpisodeId: seed.episodeId,
        testCode: "IT-LAB",
        status: "ORDERED",
        amountNet: 12,
        inPackage: false,
      },
    });
    const second = await prisma.labOrder.create({
      data: {
        organizationId: seed.organizationId,
        patientRefId: seed.patientRefId,
        clinicalEpisodeId: seed.episodeId,
        testCode: "IT-LAB",
        status: "ORDERED",
        amountNet: 12,
        inPackage: false,
      },
    });
    await applyExtraRemovals(seed.episodeId, [
      { procedureCode: "IT-LAB", qty: 1, kind: "lab", orderIds: [first.id] },
    ]);
    expect(await prisma.labOrder.findUnique({ where: { id: first.id } })).toBeNull();
    expect(await prisma.labOrder.findUnique({ where: { id: second.id } })).not.toBeNull();
    await expect(
      applyExtraRemovals(seed.episodeId, [{ procedureCode: "IT-LAB", qty: 1, kind: "visit" }]),
    ).rejects.toMatchObject({ code: "ORDER_IDS_REQUIRED" });
  });

  it("does not cancel a session that became CHECKED_IN before the adjust write", async () => {
    const seed = await seedClinicEpisode();
    const order = await orderRow(seed.episodeId, seed.openCode, {
      procedureTypeId: seed.openTypeId,
      schedulingMode: "OPEN",
    });
    adjustWriteProbe.beforeUpdate = async () => {
      await prisma.procedureOrder.update({
        where: { id: order.id },
        data: { status: "CHECKED_IN", checkedInAt: new Date() },
      });
    };
    const result = await adjustPackageAssign(seed.episodeId, {
      procedureCode: seed.openCode,
      cancelOrderIds: [order.id],
    });
    expect(result.cancelled).toBe(0);
    const row = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(row.status).toBe("CHECKED_IN");
  });

  it("counts NO_SHOW as locked when noShowBurnsQuota is on", async () => {
    const burning = await seedClinicEpisode({ quotaTotal: 1, noShowBurnsQuota: true });
    await orderRow(burning.episodeId, burning.openCode, { status: "NO_SHOW" });
    await orderRow(burning.episodeId, burning.openCode, { status: "SCHEDULED" });
    await orderRow(burning.episodeId, burning.openCode, {
      status: "SCHEDULED",
      scheduledAt: ymdAt(todayBakuYmd(), 16),
    });
    await cancelExcessPlannedSessions(burning.instanceId);
    expect(
      await prisma.procedureOrder.count({
        where: { clinicalEpisodeId: burning.episodeId, status: "SCHEDULED" },
      }),
    ).toBe(0);

    const sparing = await seedClinicEpisode({ quotaTotal: 1, noShowBurnsQuota: false });
    await orderRow(sparing.episodeId, sparing.openCode, { status: "NO_SHOW" });
    await orderRow(sparing.episodeId, sparing.openCode, { status: "SCHEDULED" });
    await orderRow(sparing.episodeId, sparing.openCode, {
      status: "SCHEDULED",
      scheduledAt: ymdAt(todayBakuYmd(), 16),
    });
    await cancelExcessPlannedSessions(sparing.instanceId);
    expect(
      await prisma.procedureOrder.count({
        where: { clinicalEpisodeId: sparing.episodeId, status: "SCHEDULED" },
      }),
    ).toBe(1);
  });

  it("rolls a replace back when creating the replacement fails", async () => {
    const seed = await seedClinicEpisode({ quotaTotal: 4 });
    const donor = await orderRow(seed.episodeId, seed.openCode, {
      procedureTypeId: seed.openTypeId,
      schedulingMode: "OPEN",
      physioFields: { zone: "arm" },
      note: "keep-note",
    });
    armPackageAssignWriteFault(0);
    await expect(
      replacePackageProcedures(seed.episodeId, {
        fromCode: seed.openCode,
        toCode: seed.replaceCode,
        qty: 1,
      }),
    ).rejects.toThrow(/INJECTED_WRITE_FAULT/);
    const row = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: donor.id } });
    expect(row.status).toBe("SCHEDULED");
    expect(await countOrders(seed.episodeId, seed.replaceCode)).toBe(0);
    clearPackageAssignWriteFault();
    const replaced = await replacePackageProcedures(seed.episodeId, {
      fromCode: seed.openCode,
      toCode: seed.replaceCode,
      qty: 1,
    });
    expect(replaced.cancelled).toBe(1);
    const next = await prisma.procedureOrder.findFirstOrThrow({
      where: { clinicalEpisodeId: seed.episodeId, procedureCode: seed.replaceCode },
    });
    expect(next.physioFields).toMatchObject({ zone: "arm" });
    expect(next.note).toBe("keep-note");
    const old = await prisma.procedureOrder.findUniqueOrThrow({ where: { id: donor.id } });
    expect(old.status).toBe("CANCELLED");
  });
});

void bakuDayBounds;
void (0 as unknown as SeededClinicEpisode);
