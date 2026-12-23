import { contraindicatedBodyParts } from "@/domain/sanatorium/contraindication-guard";
import {
  effectiveAllowedSiteCodes,
  effectivePhysioOrderFields,
  inferPhysioTypeGate,
} from "@/domain/physio/physio-type-gate";
import { BATH_FILL } from "@/domain/physio/physio-allowed-sites";
import { PhysioCatalogError } from "@/domain/physio/physio-catalog";
import {
  assertLateralityAllowed,
  parseSiteLateralityMap,
  sanitizePhysioFields,
  takeUnknownPhysioKeys,
  type PhysioOrderFields,
} from "@/domain/physio/physio-order-fields";
import {
  deriveCoarseBodyPart,
  uniqueOrderedIds,
  type ProcedureSiteApplyModeCode,
} from "@/domain/physio/physio-order-sites";
import { MAX_PACKAGE_ASSIGN_LINES } from "@/domain/sanatorium/package-assign-limits";
import {
  actorMayOverrideContraindication,
  overrideReasonTooShort,
  writeContraindicationOverrideAudit,
  type ContraindicationHit,
  type ContraindicationOverride,
} from "@/domain/sanatorium/contraindication-override";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { addBakuDays, bakuDateKey, todayBakuYmd } from "@/lib/baku-day";
import {
  defaultBathModeFromSettings,
  getSchedulingSettings,
} from "@/domain/settings/scheduling-settings";

export { MAX_PACKAGE_ASSIGN_LINES } from "@/domain/sanatorium/package-assign-limits";

/** Planner bookkeeping. The client must not supply these; seating writes them. */
const SERVER_PHYSIO_KEYS = ["seatMiss", "restYmds"] as const;

export class AssignLineGuardError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
    readonly contraindications: ContraindicationHit[] = [],
  ) {
    super(message);
    this.name = "AssignLineGuardError";
  }
}

export function assertAssignLineCount(count: number): void {
  if (count > MAX_PACKAGE_ASSIGN_LINES) {
    throw new AssignLineGuardError(
      `At most ${MAX_PACKAGE_ASSIGN_LINES} lines per save`,
      "TOO_MANY_LINES",
      400,
    );
  }
}

/**
 * Yesterday is legal only on the first save of a course with no seated rows.
 * Anything earlier is refused. A past start is never silently moved to today.
 */
export async function assertPackageAssignStart(
  episodeId: string,
  startAt: Date | null,
): Promise<void> {
  if (!startAt || Number.isNaN(startAt.getTime())) return;
  const todayYmd = todayBakuYmd();
  const yesterdayYmd = addBakuDays(todayYmd, -1);
  const startYmd = bakuDateKey(startAt);
  if (startYmd >= todayYmd) return;
  if (startYmd < yesterdayYmd) {
    throw new AssignLineGuardError(
      "Start date is before yesterday",
      "START_BEFORE_YESTERDAY",
      400,
    );
  }
  const alreadySeated = await prisma.procedureOrder.count({
    where: {
      clinicalEpisodeId: episodeId,
      status: { in: ["SCHEDULED", "CHECKED_IN", "COMPLETED", "NO_SHOW"] },
    },
  });
  if (alreadySeated > 0) {
    throw new AssignLineGuardError(
      "Yesterday is only the first save of an empty course",
      "START_NOT_EMPTY",
      400,
    );
  }
}

/** Exported for unit tests. */
export function normalizeApplyMode(
  siteCount: number,
  requested: string | null | undefined,
  forceTogether: boolean,
): ProcedureSiteApplyModeCode | null {
  if (
    requested != null &&
    requested !== "" &&
    requested !== "TURN" &&
    requested !== "TOGETHER"
  ) {
    throw new AssignLineGuardError(
      "siteApplyMode must be TOGETHER or TURN",
      "SITE_APPLY_MODE",
      400,
    );
  }
  // Fewer than two sites: the mode has no meaning. The card may still send a
  // stale or hidden TOGETHER/TURN (naftalan bath, or zones deselected to one),
  // so drop it instead of refusing the save.
  if (siteCount < 2) return null;
  if (forceTogether && requested === "TURN") {
    throw new AssignLineGuardError(
      "This procedure applies sites together",
      "SITE_APPLY_MODE",
      400,
    );
  }
  if (requested === "TURN" || requested === "TOGETHER") return requested;
  return "TOGETHER";
}

function physioFailure(err: unknown): never {
  const message = err instanceof Error ? err.message : "Invalid physio fields";
  if (/laterality/i.test(message)) {
    throw new AssignLineGuardError(message, "SITE_LATERALITY", 400);
  }
  if (/unknown physio site/i.test(message)) {
    throw new AssignLineGuardError(message, "SITE_UNKNOWN", 400);
  }
  throw new AssignLineGuardError(message, "PHYSIO_FIELDS", 400);
}

async function assertListItem(
  id: string | null | undefined,
  listKind: "DEVICE_PROGRAM" | "SUBSTANCE",
) {
  if (!id) return;
  const row = await prisma.physioListItem.findFirst({ where: { id } });
  if (!row || row.listKind !== listKind || !row.active) {
    throw new AssignLineGuardError(
      `Unknown or inactive ${listKind.toLowerCase()}`,
      "PHYSIO_FIELDS",
      400,
    );
  }
}

export type GuardedAssignLine = {
  procedureCode: string;
  qty: number;
  bodyPart?: string | null;
  physioFields?: Record<string, unknown> | null;
  siteIds?: string[];
  siteApplyMode?: "TURN" | "TOGETHER" | null;
  siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
  /**
   * Replace copies an already stored order. Unknown keys on that copy stay
   * (except server bookkeeping). A client save never sets this.
   */
  preserveStoredPhysio?: boolean;
};

type ProcedureTypeRow = {
  code: string;
  name: string;
  active: boolean;
  bodyPart: string | null;
  allowedSiteCodes: string[];
  physioOrderFields: string[];
};

/**
 * Read-only checks for new package lines and paid extras.
 * Rewrites physioFields, sites, apply mode, laterality, and bodyPart on each line.
 * Unknown codes are left for the diagnostics path. Inactive codes are refused.
 */
export async function applyAssignLineGuards(
  episodeId: string,
  lines: GuardedAssignLine[],
  override?: ContraindicationOverride | null,
): Promise<void> {
  const pending = lines.filter((line) => line.qty >= 1);
  if (pending.length === 0) return;
  const codes = [...new Set(pending.map((line) => line.procedureCode))];
  const types = await prisma.procedureType.findMany({
    where: { code: { in: codes } },
  });
  const typeByCode = new Map(types.map((row) => [row.code, row as ProcedureTypeRow]));
  const known = pending.filter((line) => typeByCode.has(line.procedureCode));
  if (known.length === 0) return;

  const organizationId = requestOrganizationId();
  const contraindicationRows = await prisma.patientContraindication.findMany({
    where: { episodeId },
    select: { id: true, bodyPart: true },
  });
  const blocked = new Set<string>();
  for (const row of contraindicationRows) {
    const code = row.bodyPart.trim().toUpperCase();
    if (code) blocked.add(code);
  }
  const refusals: ContraindicationHit[] = [];
  const settings = await getSchedulingSettings();
  const defaultDayBlock = defaultBathModeFromSettings(settings);
  const siteIds = uniqueOrderedIds(known.flatMap((line) => line.siteIds ?? []));
  const siteRows =
    siteIds.length === 0
      ? []
      : await prisma.physioSite.findMany({
          where: { id: { in: siteIds }, organizationId },
        });
  const siteById = new Map(siteRows.map((row) => [row.id, row]));

  for (const line of known) {
    const pt = typeByCode.get(line.procedureCode)!;
    if (pt.active === false) {
      throw new AssignLineGuardError(
        `Procedure ${pt.code} is inactive`,
        "PROCEDURE_INACTIVE",
        409,
      );
    }
    const orderedIds = uniqueOrderedIds(line.siteIds ?? []);
    const ordered = [];
    for (const id of orderedIds) {
      const site = siteById.get(id);
      if (!site || site.organizationId !== organizationId) {
        throw new AssignLineGuardError("Unknown physio site", "SITE_UNKNOWN", 400);
      }
      if (!site.active) {
        throw new AssignLineGuardError(
          `Physio site is inactive: ${site.code}`,
          "SITE_INACTIVE",
          409,
        );
      }
      ordered.push(site);
    }
    const gate = inferPhysioTypeGate(pt.code, pt.name);
    const allowedFields = effectivePhysioOrderFields(pt.physioOrderFields, pt.code, pt.name);
    const siteAllow = effectiveAllowedSiteCodes(pt.allowedSiteCodes, pt.code, pt.name);
    for (const site of ordered) {
      const fillChipOk =
        gate.hideSitePicker && (BATH_FILL as readonly string[]).includes(site.code);
      if (siteAllow.enforce && !siteAllow.codes.includes(site.code) && !fillChipOk) {
        throw new AssignLineGuardError(
          `Physio site not allowed for this procedure type: ${site.code}`,
          "SITE_NOT_ALLOWED",
          400,
        );
      }
    }
    const siteApplyMode = normalizeApplyMode(
      ordered.length,
      line.siteApplyMode,
      gate.forceSiteTogether,
    );
    let laterality: Record<string, "LEFT" | "RIGHT" | "BOTH" | null> = {};
    try {
      laterality = parseSiteLateralityMap(line.siteLaterality ?? {});
      assertLateralityAllowed(
        allowedFields,
        ordered.map((site) => ({ id: site.id, laterality: site.laterality })),
        laterality,
      );
    } catch (err) {
      if (err instanceof AssignLineGuardError) throw err;
      if (err instanceof PhysioCatalogError || err instanceof Error) physioFailure(err);
      throw err;
    }
    const rawFields =
      line.physioFields && typeof line.physioFields === "object" && !Array.isArray(line.physioFields)
        ? { ...line.physioFields }
        : {};
    const requestedDayBlock = rawFields.dayBlock;
    delete rawFields.dayBlock;
    for (const key of SERVER_PHYSIO_KEYS) delete rawFields[key];
    const split = takeUnknownPhysioKeys(rawFields);
    if (!line.preserveStoredPhysio && Object.keys(split.unknown).length > 0) {
      const key = Object.keys(split.unknown)[0] ?? "field";
      throw new AssignLineGuardError(
        `Unknown physio field "${key}" for procedure ${pt.code} (${pt.name})`,
        "PHYSIO_FIELDS",
        400,
      );
    }
    let fields: PhysioOrderFields;
    try {
      fields = sanitizePhysioFields(allowedFields, split.known, null);
      if (
        allowedFields.includes("DAY_BLOCK") &&
        typeof requestedDayBlock === "string" &&
        requestedDayBlock.trim()
      ) {
        const parsed = sanitizePhysioFields(
          allowedFields,
          { dayBlock: requestedDayBlock },
          null,
        );
        if (parsed.dayBlock) fields.dayBlock = parsed.dayBlock;
      }
    } catch (err) {
      if (err instanceof AssignLineGuardError) throw err;
      physioFailure(err);
    }
    if (!fields.dayBlock) fields.dayBlock = defaultDayBlock;
    await assertListItem(fields.deviceProgramId, "DEVICE_PROGRAM");
    await assertListItem(fields.substanceId, "SUBSTANCE");

    const parts = contraindicatedBodyParts({
      typeBodyPart: pt.bodyPart,
      siteCoarse: ordered.map((site) => site.coarse),
      blocked,
    });
    if (parts.length > 0) {
      const matchedIds = contraindicationRows
        .filter((row) => parts.includes(row.bodyPart.trim().toUpperCase()))
        .map((row) => row.id);
      refusals.push({
        procedureCode: pt.code,
        procedureName: pt.name,
        bodyParts: parts,
        contraindicationIds: matchedIds,
      });
    }

    line.siteIds = ordered.map((site) => site.id);
    line.siteApplyMode = siteApplyMode;
    line.siteLaterality = laterality;
    line.physioFields = {
      ...(fields as Record<string, unknown>),
      ...(line.preserveStoredPhysio ? split.unknown : {}),
    };
    line.bodyPart =
      ordered.length > 0 ? (deriveCoarseBodyPart(ordered) ?? pt.bodyPart ?? null) : (pt.bodyPart ?? null);
  }

  if (refusals.length === 0) return;
  const partList = [...new Set(refusals.flatMap((row) => row.bodyParts))].join(", ");
  if (!override) {
    throw new AssignLineGuardError(
      `Contraindicated: ${partList}`,
      "CONTRAINDICATED",
      409,
      refusals,
    );
  }
  if (!(await actorMayOverrideContraindication(override))) {
    throw new AssignLineGuardError(
      `Contraindicated: ${partList}`,
      "CONTRAINDICATION_OVERRIDE_FORBIDDEN",
      403,
      refusals,
    );
  }
  if (overrideReasonTooShort(override.reason)) {
    throw new AssignLineGuardError(
      "Contraindication override needs a reason of at least 10 characters",
      "CONTRAINDICATION_OVERRIDE_REASON_REQUIRED",
      400,
      refusals,
    );
  }
  await writeContraindicationOverrideAudit(episodeId, override, refusals);
}
