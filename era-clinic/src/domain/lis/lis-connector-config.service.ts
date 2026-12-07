import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { LisConfig } from "@era/contracts";
import { listCronOrganizationIds, resolveLoginOrganizationId, runWithSatelliteTenant } from "@era/satellite-kit";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { effectiveSendMode, parseProfileBody } from "@/domain/lis/lis-profile-merge";
import { resolveMergedProfile } from "@/domain/lis/lis-profile-template.service";
import { buildOrgSendPolicySnapshot } from "@/domain/lab/lab-send-policy";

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
    mapped.push({
      id: d.id,
      name: d.name,
      profileVersion: d.profileVersion,
      profileJson: profile,
      sendMode,
      resultReleaseMode,
      hostQueryEnabled: d.hostQueryEnabled,
      templateKey: d.templateKey ?? undefined,
      templateVersion: d.templateVersion ?? undefined,
      profileStatus: d.profileStatus,
      config: runtimeConfig,
      codeMap: d.codeMaps.map((m) => ({
        deviceCode: m.deviceCode,
        analyteCode: m.analyteCode,
        serviceCode: m.serviceCode ?? undefined,
        unitFactor: m.unitFactor != null ? Number(m.unitFactor) : undefined,
        unitOffset: m.unitOffset != null ? Number(m.unitOffset) : undefined,
        orderable: m.orderable,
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

  const config: LisConfig = {
    configVersion: "",
    devices: mapped,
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
  // Prefer real orgNo (6 digits) resolution used by staff login. No local Prisma.
  try {
    const resolved = await resolveLoginOrganizationId(trimmed);
    if ("organizationId" in resolved && typeof resolved.organizationId === "string") {
      const organizationId = resolved.organizationId.trim();
      if (organizationId) return organizationId;
    }
  } catch {
    /* fall through to the pool directory */
  }
  // SHARED has no process org. Listing Tenant on the extended client throws
  // SATELLITE_ORG_UNBOUND. Match the registry, then read that one org with the filter on.
  const organizationIds = await listCronOrganizationIds(fetchClinicPoolOrganizationIds);
  const exact = organizationIds.filter((id) => id === trimmed);
  const suffix = organizationIds.filter((id) => id !== trimmed && id.endsWith(trimmed));
  const matches = exact.length > 0 ? exact : suffix;
  if (matches.length !== 1) return null;
  const organizationId = matches[0]!;
  const row = await runWithSatelliteTenant({ organizationId }, async () => {
    // Await inside the ALS callback. A bare PrismaPromise loses the store
    // when the caller awaits it after runWithSatelliteTenant returns.
    return prisma.tenant.findFirst({
      where: { organizationId },
      select: { organizationId: true },
    });
  });
  return row?.organizationId ?? null;
}
