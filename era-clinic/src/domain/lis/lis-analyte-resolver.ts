import { prisma } from "@/lib/prisma";
import {
  matchPlatformAnalyteAlias,
  platformAnalyteAliasesFromSeed,
} from "@/domain/lis/instrument-analyte-alias-catalog";
import {
  classifyDeviceCode,
  getDeviceType,
  inferDeviceTypeId,
  lookupDeviceTypeEntry,
  type DeviceTypeHint,
} from "@/domain/lis/lis-device-type";

export type AnalyteResolveInput = {
  organizationId: string;
  orgDeviceId: string;
  vendor?: string | null;
  model?: string | null;
  firmware?: string | null;
  protocol?: string | null;
  /** Listener name or driver (`mythic-18-tcp`, `mythic`). Used only to pick a device type. */
  deviceKey?: string | null;
  deviceTypeId?: string | null;
  deviceCode: string;
  deviceName?: string | null;
  unit?: string | null;
};

export type AnalyteResolveOk = {
  kind: "resolved";
  analyteCode: string;
  unitFactor: number | null;
  unitOffset: number | null;
  decimals: number | null;
  source: "tenant" | "platform";
  aliasId: string | null;
};

export type AnalyteResolveIgnored = { kind: "ignored" };
export type AnalyteResolveUnrecognized = { kind: "unrecognized" };

export type AnalyteResolveResult = AnalyteResolveOk | AnalyteResolveIgnored | AnalyteResolveUnrecognized;

const IDENTITY_COLLISION_CODES = new Set(["PCT"]);

export function normalizeDeviceObxName(name: string | null | undefined): string | null {
  if (!name) return null;
  let s = name.trim().replace(/\s+/g, " ");
  s = s.replace(/\(.*?\)\s*$/u, "").trim();
  s = s.replace(/µ/g, "μ");
  return s.toLowerCase();
}

function inFirmwareRange(
  firmware: string | null | undefined,
  from: string | null,
  to: string | null,
): boolean {
  if (!from && !to) return true;
  const fw = (firmware ?? "").trim();
  if (!fw) return true;
  if (from && fw < from) return false;
  if (to && fw > to) return false;
  return true;
}

function effectiveObxNameNorm(deviceCode: string, deviceName?: string | null): string | null {
  return normalizeDeviceObxName(deviceName) ?? normalizeDeviceObxName(deviceCode);
}

export async function resolveAnalyteCode(input: AnalyteResolveInput): Promise<AnalyteResolveResult> {
  const code = input.deviceCode.trim();
  const nameNorm = effectiveObxNameNorm(code, input.deviceName);

  const tenantMap = await prisma.lisCodeMap.findFirst({
    where: {
      organizationId: input.organizationId,
      deviceId: input.orgDeviceId,
      deviceCode: code,
      state: { not: "REJECTED" },
    },
    select: {
      analyteCode: true,
      unitFactor: true,
      unitOffset: true,
      decimals: true,
      aliasId: true,
    },
  });
  if (tenantMap) {
    return {
      kind: "resolved",
      analyteCode: tenantMap.analyteCode,
      unitFactor: tenantMap.unitFactor != null ? Number(tenantMap.unitFactor) : null,
      unitOffset: tenantMap.unitOffset != null ? Number(tenantMap.unitOffset) : null,
      decimals: tenantMap.decimals,
      source: "tenant",
      aliasId: tenantMap.aliasId,
    };
  }

  const hint: DeviceTypeHint = {
    deviceTypeId: input.deviceTypeId,
    vendor: input.vendor,
    model: input.model,
    protocol: input.protocol,
    name: input.deviceKey ?? input.deviceName,
    device: input.deviceKey,
  };
  const typeId = inferDeviceTypeId(hint);
  const classified = classifyDeviceCode({ ...hint, deviceTypeId: typeId }, code);
  if (classified.ignored) return { kind: "ignored" };
  if (classified.analyteCode) {
    return {
      kind: "resolved",
      analyteCode: classified.analyteCode,
      unitFactor: classified.unitFactor,
      unitOffset: classified.unitOffset,
      decimals: null,
      source: "platform",
      aliasId: null,
    };
  }

  const type = getDeviceType(typeId);
  const vendor = (input.vendor ?? "").trim();
  const model = (input.model ?? "").trim();
  const protocol = (input.protocol ?? "").trim();
  const aliasWhere =
    type != null
      ? {
          OR: [
            { deviceTypeId: type.id },
            { vendor: type.vendor, model: type.aliasModel, protocol: type.aliasProtocol },
          ],
        }
      : vendor && model && protocol
        ? { vendor, model, protocol }
        : null;
  if (aliasWhere) {
    const aliases = await prisma.instrumentAnalyteAlias.findMany({
      where: {
        AND: [
          aliasWhere,
          { status: { in: ["ACTIVE", "PROPOSED"] } },
          {
            OR: [
              { deviceCode: code, keyKind: "code" },
              ...(nameNorm ? [{ deviceNameNorm: nameNorm, keyKind: "name" }] : []),
              ...(nameNorm
                ? [{ deviceCode: code, deviceNameNorm: nameNorm, keyKind: "code+name" }]
                : []),
            ],
          },
        ],
      },
    });
    const match = aliases.find((a) => inFirmwareRange(input.firmware, a.firmwareFrom, a.firmwareTo));
    if (match) {
      if (match.analyteCode === "__IGNORE__") return { kind: "ignored" };
      return {
        kind: "resolved",
        analyteCode: match.analyteCode,
        unitFactor: match.unitFactor != null ? Number(match.unitFactor) : null,
        unitOffset: match.unitOffset != null ? Number(match.unitOffset) : null,
        decimals: null,
        source: "platform",
        aliasId: match.id,
      };
    }
  }

  const seedAlias = matchPlatformAnalyteAlias(hint, code, nameNorm, platformAnalyteAliasesFromSeed());
  if (seedAlias) {
    if (seedAlias.analyteCode === "__IGNORE__") return { kind: "ignored" };
    return {
      kind: "resolved",
      analyteCode: seedAlias.analyteCode,
      unitFactor: seedAlias.unitFactor,
      unitOffset: seedAlias.unitOffset,
      decimals: null,
      source: "platform",
      aliasId: null,
    };
  }

  const dict = await prisma.analyteDictionary.findUnique({
    where: { code },
    select: { code: true, decimals: true, status: true },
  });
  if (dict && dict.status !== "DEPRECATED" && !IDENTITY_COLLISION_CODES.has(code)) {
    return {
      kind: "resolved",
      analyteCode: code,
      unitFactor: null,
      unitOffset: null,
      decimals: dict.decimals,
      source: "platform",
      aliasId: null,
    };
  }

  return { kind: "unrecognized" };
}

/** Test helper: synchronous resolution using in-memory alias rows (unit tests). */
export function resolveAnalyteCodeWithAliases(
  input: AnalyteResolveInput,
  aliases: Array<{
    vendor: string;
    model: string;
    protocol: string;
    keyKind: string;
    deviceCode?: string | null;
    deviceNameNorm?: string | null;
    analyteCode: string;
    unitFactor?: number | null;
    unitOffset?: number | null;
    status?: string;
  }>,
  tenant?: { analyteCode: string; unitFactor?: number | null; unitOffset?: number | null; decimals?: number | null } | null,
): AnalyteResolveResult {
  if (tenant) {
    return {
      kind: "resolved",
      analyteCode: tenant.analyteCode,
      unitFactor: tenant.unitFactor ?? null,
      unitOffset: tenant.unitOffset ?? null,
      decimals: tenant.decimals ?? null,
      source: "tenant",
      aliasId: null,
    };
  }
  const code = input.deviceCode.trim();
  const nameNorm = effectiveObxNameNorm(code, input.deviceName);
  const vendor = (input.vendor ?? "").trim();
  const model = (input.model ?? "").trim();
  const protocol = (input.protocol ?? "").trim();
  const hint: DeviceTypeHint = {
    deviceTypeId: input.deviceTypeId,
    vendor,
    model,
    protocol,
    device: input.deviceKey,
    name: input.deviceKey,
  };
  const typeId = inferDeviceTypeId(hint);
  const classified = classifyDeviceCode({ ...hint, deviceTypeId: typeId }, code);
  if (classified.ignored) return { kind: "ignored" };
  if (classified.analyteCode) {
    return {
      kind: "resolved",
      analyteCode: classified.analyteCode,
      unitFactor: classified.unitFactor,
      unitOffset: classified.unitOffset,
      decimals: null,
      source: "platform",
      aliasId: null,
    };
  }
  for (const a of aliases) {
    const aliasType = inferDeviceTypeId({ vendor: a.vendor, model: a.model, protocol: a.protocol });
    const sameType = Boolean(typeId && aliasType === typeId);
    const exact = a.vendor === vendor && a.model === model && a.protocol === protocol;
    if (!sameType && !exact) continue;
    if (a.status === "REJECTED") continue;
    const kind = a.keyKind;
    const codeMatch = kind === "code" || kind === "code+name" ? a.deviceCode === code : true;
    const nameMatch =
      kind === "name" || kind === "code+name" ? a.deviceNameNorm === nameNorm : true;
    if (kind === "code" && !codeMatch) continue;
    if (kind === "name" && !nameMatch) continue;
    if (kind === "code+name" && !(codeMatch && nameMatch)) continue;
    if (a.analyteCode === "__IGNORE__") return { kind: "ignored" };
    return {
      kind: "resolved",
      analyteCode: a.analyteCode,
      unitFactor: a.unitFactor ?? null,
      unitOffset: a.unitOffset ?? null,
      decimals: null,
      source: "platform",
      aliasId: null,
    };
  }
  if (IDENTITY_COLLISION_CODES.has(code)) return { kind: "unrecognized" };
  return { kind: "unrecognized" };
}