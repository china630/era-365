import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { LisConfig } from "@era/contracts";
import { resolveLoginOrganizationId } from "@era/satellite-kit";
import { effectiveSendMode, parseProfileBody } from "@/domain/lis/lis-profile-merge";
import { resolveMergedProfile } from "@/domain/lis/lis-profile-template.service";
import { buildOrgSendPolicySnapshot } from "@/domain/lab/lab-send-policy";
import {
  deviceTypeDefaultCodes,
  inferDeviceTypeId,
  mergeEffectiveCodeMap,
} from "@/domain/lis/lis-device-type";

export async function buildConnectorConfig(
  organizationId: string,
  connectorId: string,
): Promise<{ config: LisConfig; etag: string }> {
  const devices = await prisma.lisDevice.findMany({
    where: { organizationId, connectorId, active: true },
    include: { codeMaps: true },
    orderBy: { name: "asc" },
  });

  const mapped = [];
  for (const d of devices) {
    let profile: unknown = d.profileJson;
    try {
      const parsed = parseProfileBody(d.profileJson);
      profile = await resolveMergedProfile(parsed);
    } catch {
      /* keep raw string/json */
      try {
        profile = JSON.parse(d.profileJson);
      } catch {
        profile = d.profileJson;
      }
    }
    const sendMode = effectiveSendMode({
      sendMode: d.sendMode,
      profileStatus: d.profileStatus,
    });
    let runtimeConfig: Record<string, unknown> | undefined;
    const rawCfg = (d as { config?: string | null }).config;
    if (rawCfg) {
      try {
        runtimeConfig = JSON.parse(rawCfg) as Record<string, unknown>;
      } catch {
        runtimeConfig = undefined;
      }
    }
    const releaseModeRaw = String(
      (d as { resultReleaseMode?: string }).resultReleaseMode ?? "confirm",
    )
      .trim()
      .toLowerCase();
    const resultReleaseMode: "confirm" | "auto" =
      releaseModeRaw === "auto" ? "auto" : "confirm";
    const deviceRow = d as typeof d & { deviceTypeId?: string | null; vendor?: string | null; model?: string | null; protocol?: string | null };
    const deviceTypeId =
      deviceRow.deviceTypeId ||
      inferDeviceTypeId({
        name: d.name,
        vendor: deviceRow.vendor,
        model: deviceRow.model,
        protocol: deviceRow.protocol,
      });
    const effectiveMap = mergeEffectiveCodeMap(
      deviceTypeDefaultCodes(deviceTypeId),
      d.codeMaps.map((m) => {
        const rec = m as typeof m & {
          deviceUnit?: string | null;
          deviceName?: string | null;
          needsReview?: boolean;
        };
        return {
          deviceCode: m.deviceCode,
          analyteCode: m.analyteCode,
          serviceCode: m.serviceCode ?? undefined,
          unitFactor: m.unitFactor != null ? Number(m.unitFactor) : undefined,
          unitOffset: m.unitOffset != null ? Number(m.unitOffset) : undefined,
          deviceUnit: rec.deviceUnit ?? undefined,
          deviceName: rec.deviceName ?? undefined,
          needsReview: rec.needsReview ?? undefined,
          ignored: m.analyteCode === "IGNORE" || m.state === "IGNORED",
          orderable: m.orderable,
        };
      }),
    );
    mapped.push({
      id: d.id,
      name: d.name,
      deviceTypeId: deviceTypeId ?? undefined,
      vendor: deviceRow.vendor ?? undefined,
      model: deviceRow.model ?? undefined,
      protocol: deviceRow.protocol ?? undefined,
      profileVersion: d.profileVersion,
      profileJson: profile,
      sendMode,
      resultReleaseMode,
      hostQueryEnabled: d.hostQueryEnabled,
      templateKey: d.templateKey ?? undefined,
      templateVersion: d.templateVersion ?? undefined,
      profileStatus: d.profileStatus,
      config: runtimeConfig,
      codeMap: effectiveMap.map((m) => ({
        deviceCode: m.deviceCode,
        analyteCode: m.analyteCode,
        serviceCode: m.serviceCode,
        unitFactor: m.unitFactor,
        unitOffset: m.unitOffset,
        deviceUnit: m.deviceUnit,
        deviceName: m.deviceName,
        needsReview: m.needsReview,
        ignored: m.ignored,
        orderable: m.orderable !== false,
      })),
    });
  }

  const connector = await prisma.lisConnector.findFirst({
    where: { id: connectorId, organizationId },
    select: { id: true, name: true },
  });

  const { getLisUnmatchedPolicy } = await import("@/domain/lis/lis-unmatched.service");
  const policy = await getLisUnmatchedPolicy(organizationId);
  const sendPolicy = await buildOrgSendPolicySnapshot(organizationId);

  const dictRows = await prisma.analyteDictionary.findMany({
    where: { active: true },
    select: {
      code: true,
      unit: true,
      labelAz: true,
      labelRu: true,
      labelEn: true,
      refMin: true,
      refMax: true,
      boundKind: true,
      normTextAz: true,
      normTextRu: true,
      normTextEn: true,
    },
  });
  const analytes = dictRows.map((a) => ({
    code: a.code,
    unit: a.unit ?? undefined,
    label: { az: a.labelAz, ru: a.labelRu, en: a.labelEn },
    refMin: a.refMin ?? undefined,
    refMax: a.refMax ?? undefined,
    boundKind: a.boundKind ?? undefined,
    normText: {
      az: a.normTextAz ?? undefined,
      ru: a.normTextRu ?? undefined,
      en: a.normTextEn ?? undefined,
    },
  }));

  const config: LisConfig = {
    configVersion: "",
    devices: mapped,
    analytes,
    capabilities: ["match.labOrderId", "raw-results", "board.panelStatus", "send-panels"],
    connector: connector ? { id: connector.id, name: connector.name } : undefined,
    sendPolicy,
    policy: {
      unmatchedAutoArchiveDays: policy.unmatchedAutoArchiveDays,
      unmatchedRetentionDays: policy.unmatchedRetentionDays,
      highlightHours: policy.highlightHours,
      unmatchedAutoArchiveHours: policy.unmatchedAutoArchiveHours,
      unmatchedLocalRetentionDays: policy.unmatchedLocalRetentionDays,
      unmatchedArchiveOnCheckout: policy.unmatchedArchiveOnCheckout,
      unmatchedCheckoutGraceHours: policy.unmatchedCheckoutGraceHours,
    },
  };
  const etag = createHash("sha256").update(JSON.stringify(config)).digest("hex").slice(0, 16);
  config.configVersion = etag;
  return { config, etag };
}

export async function resolveOrganizationIdFromPairCode(orgCode: string): Promise<string | null> {
  const trimmed = orgCode.trim();
  // Prefer real orgNo (6 digits) resolution used by staff login.
  try {
    const resolved = await resolveLoginOrganizationId(trimmed);
    if ("organizationId" in resolved && typeof resolved.organizationId === "string") {
      return resolved.organizationId;
    }
  } catch {
    /* fall through to UUID/suffix */
  }
  const { findInClinicPool } = await import("@/lib/clinic-pool-tenant");
  const exactHit = await findInClinicPool(async (organizationId) =>
    organizationId === trimmed ? organizationId : null,
  );
  if (exactHit) return exactHit.value;

  const suffixHits: string[] = [];
  const { listClinicPoolOrganizationIds } = await import("@/lib/clinic-pool-tenant");
  const pool = await listClinicPoolOrganizationIds();
  for (const organizationId of pool) {
    if (organizationId.endsWith(trimmed)) suffixHits.push(organizationId);
  }
  if (suffixHits.length === 1) return suffixHits[0]!;
  return null;
}
