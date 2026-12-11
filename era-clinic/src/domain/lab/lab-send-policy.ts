import { prisma } from "@/lib/prisma";

export type SendModeResolved = "MANUAL" | "AUTO";
export type SendPolicySource = "global" | "device" | "panel";

export type SendPolicy = {
  mode: SendModeResolved;
  source: SendPolicySource;
  autoSendEnabled: boolean;
};

/**
 * Stage-1 send policy: global SystemConfig `lis.autoSend.enabled` (absent/false → MANUAL for all).
 * Stage-2 hook: panel-level table (create-only migration) — not built yet.
 */
export async function resolveSendPolicy(input: {
  organizationId: string;
  lisDeviceId?: string | null;
  serviceCode?: string | null;
}): Promise<SendPolicy> {
  const row = await prisma.systemConfig.findUnique({
    where: { key: "lis.autoSend.enabled" },
    select: { value: true },
  });
  const autoSendEnabled = String(row?.value ?? "").toLowerCase() === "true";
  if (!autoSendEnabled) {
    return { mode: "MANUAL", source: "global", autoSendEnabled: false };
  }

  if (input.lisDeviceId) {
    const device = await prisma.lisDevice.findFirst({
      where: { id: input.lisDeviceId, organizationId: input.organizationId },
      select: { sendMode: true },
    });
    const sm = String(device?.sendMode ?? "");
    if (sm === "AUTO_SEND" || sm === "AUTO_PUBLISH") {
      return { mode: "AUTO", source: "device", autoSendEnabled: true };
    }
    if (sm === "TECH_REVIEW" || sm === "CAPTURE_ONLY") {
      return { mode: "MANUAL", source: "device", autoSendEnabled: true };
    }
  }

  // TODO(stage-2): panel policy table lookup by serviceCode (create-only migration).
  void input.serviceCode;
  return { mode: "AUTO", source: "global", autoSendEnabled: true };
}

/**
 * Connector hand entry sets protocol MANUAL and follows AUTO/MANUAL like an analyzer.
 * ERA web saves leave protocol empty and still apply immediately.
 */
export function rawResultWaitsForExplicitSend(
  raw: { source: string; protocol?: string | null },
  mode: SendModeResolved,
): boolean {
  if (mode !== "MANUAL") return false;
  if (raw.source === "MANUAL" && raw.protocol !== "MANUAL") return false;
  return true;
}

export async function buildOrgSendPolicySnapshot(organizationId: string) {
  const base = await resolveSendPolicy({ organizationId });
  const devices = await prisma.lisDevice.findMany({
    where: { organizationId },
    select: { id: true, name: true, sendMode: true },
    orderBy: { name: "asc" },
  });
  return {
    mode: base.mode,
    source: base.source,
    autoSendEnabled: base.autoSendEnabled,
    devices: await Promise.all(
      devices.map(async (d) => {
        const p = await resolveSendPolicy({
          organizationId,
          lisDeviceId: d.id,
        });
        return {
          lisDeviceId: d.id,
          name: d.name,
          mode: p.mode,
          source: p.source,
        };
      }),
    ),
  };
}
