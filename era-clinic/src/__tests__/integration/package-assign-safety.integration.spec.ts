/**
 * PR C: contraindications, inactive catalog, sites, physio whitelist,
 * line cap and catalog price on the live assign path.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { enterRequestTenant } from "../../lib/request-organization";
import { commitPackageAssign } from "../../domain/sanatorium/package-assign-commit.service";
import { getPackageAssignSnapshot, PackageAssignError } from "../../domain/sanatorium/package-assign.service";
import { prescribeExtras } from "../../domain/sanatorium/extras-assign.service";
import { completeProcedureOrder } from "../../domain/procedure/procedure-completion.service";
import { countOrders, seedClinicEpisode } from "./seed-clinic-episode";
import { addBakuDays, todayBakuYmd } from "@/lib/baku-day";

function ymdAt(ymd: string, hour: number): Date {
  return new Date(`${ymd}T${String(hour).padStart(2, "0")}:00:00+04:00`);
}

const originalFetch = globalThis.fetch;

function expectCode(err: unknown, code: string) {
  expect(err).toBeInstanceOf(PackageAssignError);
  expect((err as PackageAssignError).code).toBe(code);
}

async function rejectCommit(
  seed: Awaited<ReturnType<typeof seedClinicEpisode>>,
  input: Parameters<typeof commitPackageAssign>[1],
  code: string,
) {
  const before = await countOrders(seed.episodeId);
  try {
    await commitPackageAssign(seed.episodeId, input);
    throw new Error(`expected ${code}`);
  } catch (err) {
    if (err instanceof Error && err.message === `expected ${code}`) throw err;
    expectCode(err, code);
  }
  expect(await countOrders(seed.episodeId)).toBe(before);
}

describe("package assign clinical safety (postgres)", () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("rejects a contraindicated body part on commit and extras and writes nothing", async () => {
    const seed = await seedClinicEpisode();
    await prisma.procedureType.update({
      where: { id: seed.openTypeId },
      data: { bodyPart: "BACK" },
    });
    await prisma.procedureType.update({
      where: { id: seed.extraTypeId },
      data: { bodyPart: "BACK" },
    });
    await prisma.patientContraindication.create({
      data: {
        organizationId: seed.organizationId,
        patientRefId: seed.patientRefId,
        episodeId: seed.episodeId,
        bodyPart: "BACK",
        note: "integration",
      },
    });
    await rejectCommit(
      seed,
      { lines: [{ procedureCode: seed.openCode, qty: 1 }] },
      "CONTRAINDICATED",
    );
    await expect(
      prescribeExtras(seed.episodeId, [{ procedureCode: seed.extraCode, qty: 1, bodyPart: "BACK" }]),
    ).rejects.toMatchObject({ code: "CONTRAINDICATED" });
    expect(await countOrders(seed.episodeId)).toBe(0);
  });

  it("rejects a contraindicated site coarse part", async () => {
    const seed = await seedClinicEpisode();
    const site = await prisma.physioSite.create({
      data: {
        organizationId: seed.organizationId,
        code: `BACK-${seed.organizationId.slice(-6)}`,
        kind: "LOCAL",
        titleAz: "Bel",
        titleRu: "Спина",
        titleEn: "Back",
        titleLa: "Dorsum",
        coarse: ["BACK"],
        laterality: false,
      },
    });
    await prisma.procedureType.update({
      where: { id: seed.openTypeId },
      data: { allowedSiteCodes: [site.code], needsSite: true },
    });
    await prisma.patientContraindication.create({
      data: {
        organizationId: seed.organizationId,
        patientRefId: seed.patientRefId,
        episodeId: seed.episodeId,
        bodyPart: "BACK",
      },
    });
    await rejectCommit(
      seed,
      { lines: [{ procedureCode: seed.openCode, qty: 1, siteIds: [site.id] }] },
      "CONTRAINDICATED",
    );
  });

  it("rejects a new inactive procedure and still shows and completes the old order", async () => {
    const seed = await seedClinicEpisode();
    const today = todayBakuYmd();
    const existing = await prisma.procedureOrder.create({
      data: {
        organizationId: seed.organizationId,
        patientRefId: seed.patientRefId,
        clinicalEpisodeId: seed.episodeId,
        procedureTypeId: seed.openTypeId,
        procedureCode: seed.openCode,
        procedureName: "Open procedure",
        scheduledAt: ymdAt(today, 11),
        endsAt: ymdAt(today, 12),
        status: "SCHEDULED",
        inPackage: true,
        packageQuotaCode: seed.openCode,
        amountNet: new Prisma.Decimal(0),
      },
    });
    await prisma.procedureType.update({
      where: { id: seed.openTypeId },
      data: { active: false },
    });
    await rejectCommit(
      seed,
      { lines: [{ procedureCode: seed.openCode, qty: 1 }] },
      "PROCEDURE_INACTIVE",
    );
    const snap = await getPackageAssignSnapshot(seed.episodeId);
    expect(snap.assigned.some((row) => row.procedureCode === seed.openCode)).toBe(true);
    expect(snap.balances.find((row) => row.procedureCode === seed.openCode)?.bookable).toBe(false);
    const previousFetch = global.fetch;
    const previousUrl = process.env.ORCHESTRATOR_URL;
    const previousToken = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    process.env.ORCHESTRATOR_URL = "http://127.0.0.1:9";
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "integration-token";
    global.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("channels/check")) {
        return new Response(JSON.stringify({ enabled: true }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    try {
      const done = await completeProcedureOrder(
        existing.id,
        { userId: "it-user", canOverrideCheckIn: true },
        {},
        { allowScheduled: true },
      );
      expect(done.status).toBe("COMPLETED");
    } finally {
      global.fetch = previousFetch;
      if (previousUrl === undefined) delete process.env.ORCHESTRATOR_URL;
      else process.env.ORCHESTRATOR_URL = previousUrl;
      if (previousToken === undefined) delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
      else process.env.SATELLITE_EVENT_SERVICE_TOKEN = previousToken;
    }
  });

  it("rejects a foreign site and a site the procedure does not allow", async () => {
    const seed = await seedClinicEpisode();
    const otherOrg = `org-other-${seed.organizationId.slice(-8)}`;
    enterRequestTenant(otherOrg);
    await prisma.tenant.create({
      data: {
        organizationId: otherOrg,
        code: `OT-${seed.organizationId.slice(-6)}`,
        name: "Other clinic",
        laneGateJson: JSON.stringify({
          careTeam: false,
          anamnesis: false,
          primaryExam: false,
          programPick: false,
        }),
        noShowBurnsQuota: false,
        extraProcedureRoute: "PLAN_BEFORE_PAY",
        closedWeekdays: [],
      },
    });
    const foreign = await prisma.physioSite.create({
      data: {
        organizationId: otherOrg,
        code: `FOR-${seed.organizationId.slice(-6)}`,
        kind: "LOCAL",
        titleAz: "Yad",
        titleRu: "Чужая",
        titleEn: "Foreign",
        titleLa: "Aliena",
        coarse: ["NECK"],
        laterality: false,
      },
    });
    enterRequestTenant(seed.organizationId);
    const local = await prisma.physioSite.create({
      data: {
        organizationId: seed.organizationId,
        code: `NECK-${seed.organizationId.slice(-6)}`,
        kind: "LOCAL",
        titleAz: "Boyun",
        titleRu: "Шея",
        titleEn: "Neck",
        titleLa: "Collum",
        coarse: ["NECK"],
        laterality: false,
      },
    });
    await prisma.procedureType.update({
      where: { id: seed.openTypeId },
      data: { allowedSiteCodes: ["SOME-OTHER-ZONE"], needsSite: true },
    });
    await rejectCommit(
      seed,
      { lines: [{ procedureCode: seed.openCode, qty: 1, siteIds: [foreign.id] }] },
      "SITE_UNKNOWN",
    );
    await rejectCommit(
      seed,
      { lines: [{ procedureCode: seed.openCode, qty: 1, siteIds: [local.id] }] },
      "SITE_NOT_ALLOWED",
    );
  });

  it("does not store forged client physio fields", async () => {
    const seed = await seedClinicEpisode();
    await rejectCommit(
      seed,
      { lines: [{ procedureCode: seed.openCode, qty: 1, physioFields: { forged: true } }] },
      "PHYSIO_FIELDS",
    );
    await commitPackageAssign(seed.episodeId, {
      lines: [
        {
          procedureCode: seed.openCode,
          qty: 1,
          physioFields: { seatMiss: 1, restYmds: ["2020-01-01"] },
        },
      ],
    });
    const row = await prisma.procedureOrder.findFirst({
      where: { clinicalEpisodeId: seed.episodeId, procedureCode: seed.openCode },
    });
    const fields = (row?.physioFields ?? {}) as Record<string, unknown>;
    expect(fields.seatMiss).toBeUndefined();
    expect(fields.restYmds).toBeUndefined();
    expect(fields.forged).toBeUndefined();
  });

  it("rejects more than 40 lines and a start before yesterday", async () => {
    const seed = await seedClinicEpisode();
    const lines = Array.from({ length: 41 }, () => ({ procedureCode: seed.openCode, qty: 1 }));
    await rejectCommit(seed, { lines }, "TOO_MANY_LINES");
    const tooEarly = addBakuDays(todayBakuYmd(), -2);
    await rejectCommit(
      seed,
      { lines: [{ procedureCode: seed.openCode, qty: 1 }], startOn: tooEarly, startHour: 9 },
      "START_BEFORE_YESTERDAY",
    );
  });

  it("refuses an extra that has no catalog price and stores nothing", async () => {
    const seed = await seedClinicEpisode();
    await prisma.serviceCatalogCache.deleteMany({
      where: { organizationId: seed.organizationId, code: seed.extraCode },
    });
    await expect(
      prescribeExtras(seed.episodeId, [{ procedureCode: seed.extraCode, qty: 1 }]),
    ).rejects.toMatchObject({ code: "PRICE_MISSING" });
    expect(await countOrders(seed.episodeId)).toBe(0);
    await prisma.serviceCatalogCache.create({
      data: {
        organizationId: seed.organizationId,
        code: seed.extraCode,
        description: "Priced extra",
        amount: 18,
        listAmount: 18,
        kind: "PROCEDURE",
      },
    });
    await prescribeExtras(seed.episodeId, [{ procedureCode: seed.extraCode, qty: 1 }]);
    const row = await prisma.procedureOrder.findFirst({
      where: { clinicalEpisodeId: seed.episodeId, procedureCode: seed.extraCode },
    });
    expect(Number(row?.amountNet)).toBe(18);
  });
});
