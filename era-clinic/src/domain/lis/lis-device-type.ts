import { readFileSync } from "node:fs";
import { bakuDateKey } from "@/lib/baku-day";
import path from "node:path";

/**
 * Global analyzer dictionary. Stable ids replace vendor/model/protocol string equality.
 * Clinic LisCodeMap overrides these defaults. The connector and the server both
 * classify through the effective map built from this catalog.
 */
export type LisDeviceTypeDef = {
  id: string;
  vendor: string;
  model: string;
  driver: string;
  protocol: string;
  templateKey: string | null;
  /** Seed CSV triple, when it is longer than the connector's short strings. */
  aliasModel: string;
  aliasProtocol: string;
  /** Lowercase tokens. The first type whose token appears in the haystack wins. */
  keys: string[];
};

export const LIS_DEVICE_TYPES: LisDeviceTypeDef[] = [
  {
    id: "orphee.mythic18",
    vendor: "Orphee",
    model: "Mythic 18",
    driver: "mythic-c2",
    protocol: "mythic-c2",
    templateKey: "orphee.mythic18",
    aliasModel: "Mythic 18",
    aliasProtocol: "mythic-c2 (CRC16/MODBUS)",
    keys: ["orphee.mythic18", "mythic-18", "mythic-c2", "mythic"],
  },
  {
    id: "mindray.bc-6000",
    vendor: "Mindray",
    model: "BC-6000",
    driver: "hl7-generic",
    protocol: "HL7",
    templateKey: null,
    aliasModel: "BC-6000",
    aliasProtocol: "HL7",
    keys: ["mindray.bc-6000", "bc-6000", "bc-6200", "bc6000"],
  },
  {
    id: "mindray.bs-series",
    vendor: "Mindray",
    model: "BS-240Pro",
    driver: "hl7-generic",
    protocol: "HL7",
    templateKey: "mindray.bs-series",
    aliasModel: "BS-240Pro",
    aliasProtocol: "HL7",
    keys: ["mindray.bs-series", "mindray-hl7", "bs-240", "bs240", "bs-480", "bs480", "mindray"],
  },
  {
    id: "wondfo.finecare-plus",
    vendor: "Wondfo",
    model: "Finecare Plus",
    driver: "hl7-generic",
    protocol: "HL7",
    templateKey: null,
    aliasModel: "Finecare Plus",
    aliasProtocol: "HL7",
    keys: ["wondfo.finecare-plus", "finecare-plus"],
  },
  {
    id: "wondfo.finecare-fs114",
    vendor: "Wondfo",
    model: "Finecare FS-114",
    driver: "hl7-generic",
    protocol: "HL7",
    templateKey: "wondfo.finecare-fs114",
    aliasModel: "Finecare FS-114",
    aliasProtocol: "HL7",
    keys: ["wondfo.finecare-fs114", "finecare-fs114", "finecare-tcp", "fs-114", "finecare"],
  },
  {
    id: "abbott.alinity",
    vendor: "Abbott",
    model: "Alinity",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "Alinity",
    aliasProtocol: "ASTM",
    keys: ["abbott.alinity", "alinity"],
  },
  {
    id: "abbott.architect",
    vendor: "Abbott",
    model: "Architect",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "Architect",
    aliasProtocol: "ASTM",
    keys: ["abbott.architect", "architect"],
  },
  {
    id: "beckman.dxi",
    vendor: "Beckman",
    model: "DxI",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "DxI",
    aliasProtocol: "ASTM",
    keys: ["beckman.dxi", "dxi"],
  },
  {
    id: "biorad.d-10",
    vendor: "Bio-Rad",
    model: "D-10",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "D-10",
    aliasProtocol: "ASTM",
    keys: ["biorad.d-10", "d-10"],
  },
  {
    id: "roche.cobas-6000",
    vendor: "Roche",
    model: "cobas 6000",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "cobas 6000",
    aliasProtocol: "ASTM",
    keys: ["roche.cobas-6000", "cobas-6000", "cobas 6000"],
  },
  {
    id: "roche.cobas-e411",
    vendor: "Roche",
    model: "cobas e 411",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "cobas e 411",
    aliasProtocol: "ASTM",
    keys: ["roche.cobas-e411", "cobas-e411", "e411", "e 411"],
  },
  {
    id: "siemens.immulite-2000",
    vendor: "Siemens",
    model: "Immulite 2000",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "Immulite 2000",
    aliasProtocol: "ASTM",
    keys: ["siemens.immulite-2000", "immulite"],
  },
  {
    id: "snibe.maglumi",
    vendor: "Snibe",
    model: "Maglumi",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "Maglumi",
    aliasProtocol: "ASTM",
    keys: ["snibe.maglumi", "maglumi"],
  },
  {
    id: "sysmex.cs-2500",
    vendor: "Sysmex",
    model: "CS-2500",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "CS-2500",
    aliasProtocol: "ASTM",
    keys: ["sysmex.cs-2500", "cs-2500"],
  },
  {
    id: "sysmex.xn-l",
    vendor: "Sysmex",
    model: "XN-L",
    driver: "astm",
    protocol: "ASTM",
    templateKey: null,
    aliasModel: "XN-L",
    aliasProtocol: "ASTM",
    keys: ["sysmex.xn-l", "xn-l"],
  },
];

const BY_ID = new Map(LIS_DEVICE_TYPES.map((t) => [t.id, t]));

export function getDeviceType(id: string | null | undefined): LisDeviceTypeDef | null {
  if (!id) return null;
  return BY_ID.get(id.trim()) ?? null;
}

export type DeviceTypeHint = {
  deviceTypeId?: string | null;
  name?: string | null;
  device?: string | null;
  driver?: string | null;
  vendor?: string | null;
  model?: string | null;
  protocol?: string | null;
};

function haystack(input: DeviceTypeHint): string {
  return [input.deviceTypeId, input.name, input.device, input.driver, input.vendor, input.model, input.protocol]
    .map((p) => (p ?? "").toLowerCase().trim())
    .filter(Boolean)
    .join(" ");
}

/** One id for connector short strings and for the seed's long model/protocol. */
export function inferDeviceTypeId(input: DeviceTypeHint): string | null {
  const explicit = (input.deviceTypeId ?? "").trim();
  if (explicit && BY_ID.has(explicit)) return explicit;
  const blob = haystack(input);
  if (!blob) return null;
  for (const t of LIS_DEVICE_TYPES) {
    if (t.keys.some((k) => blob.includes(k))) return t.id;
  }
  return null;
}

export type DeviceTypeCode = {
  deviceCode: string;
  analyteCode: string;
  deviceName?: string;
  deviceUnit?: string;
  serviceCode?: string;
  unitFactor?: number;
  unitOffset?: number;
  needsReview?: boolean;
  ignored?: boolean;
  orderable?: boolean;
};

type TemplateFile = { key?: string; entries?: DeviceTypeCode[] };

const templateCache = new Map<string, DeviceTypeCode[]>();

function templatesDir(): string {
  return path.join(process.cwd(), "prisma", "seed-data", "lis-code-map-templates");
}

export function deviceTypeDefaultCodes(deviceTypeId: string | null | undefined): DeviceTypeCode[] {
  const type = getDeviceType(deviceTypeId);
  if (!type?.templateKey) return [];
  const cached = templateCache.get(type.templateKey);
  if (cached) return cached;
  try {
    const raw = JSON.parse(
      readFileSync(path.join(templatesDir(), `${type.templateKey}.json`), "utf8"),
    ) as TemplateFile;
    const entries = (raw.entries ?? []).filter((e) => (e.deviceCode || "").trim());
    templateCache.set(type.templateKey, entries);
    return entries;
  } catch {
    templateCache.set(type.templateKey, []);
    return [];
  }
}

export type ClassifiedCode = {
  analyteCode: string | null;
  ignored: boolean;
  unitFactor: number | null;
  unitOffset: number | null;
  source: "device-type" | "none";
};

const IDENTITY_FORBIDDEN = new Set(["PCT"]);

function obxLookupNorm(key: string): string {
  let s = key.trim().replace(/\s+/g, " ");
  s = s.replace(/\(.*?\)\s*$/u, "").trim();
  s = s.replace(/µ/g, "μ");
  return s.toLowerCase();
}

/** Match OBX device code or full test name against template deviceCode / deviceName (incl. Mindray suffix strip). */
export function lookupDeviceTypeEntry(
  deviceTypeId: string | null | undefined,
  lookupKey: string,
): DeviceTypeCode | null {
  const key = lookupKey.trim();
  if (!deviceTypeId || !key || key.includes(",")) return null;
  const entries = deviceTypeDefaultCodes(deviceTypeId);
  const upper = key.toUpperCase();
  const norm = obxLookupNorm(key);
  for (const e of entries) {
    const dc = (e.deviceCode || "").trim();
    const dn = (e.deviceName || "").trim();
    if (dc && dc.toUpperCase() === upper) return e;
    if (dn && dn.toUpperCase() === upper) return e;
    if (norm) {
      if (dc && obxLookupNorm(dc) === norm) return e;
      if (dn && obxLookupNorm(dn) === norm) return e;
    }
  }
  return null;
}

/** Device-type default for one code. Does not apply clinic overrides or catalog identity. */
export function classifyDeviceCode(
  hint: DeviceTypeHint,
  deviceCode: string,
): ClassifiedCode {
  const code = deviceCode.trim();
  const typeId = inferDeviceTypeId(hint);
  if (!typeId || !code || code.includes(",")) {
    return { analyteCode: null, ignored: false, unitFactor: null, unitOffset: null, source: "none" };
  }
  const hit = lookupDeviceTypeEntry(typeId, code);
  if (!hit) {
    return { analyteCode: null, ignored: false, unitFactor: null, unitOffset: null, source: "none" };
  }
  if (hit.ignored || hit.analyteCode === "IGNORE" || hit.analyteCode === "__IGNORE__") {
    return { analyteCode: null, ignored: true, unitFactor: null, unitOffset: null, source: "device-type" };
  }
  const analyte = (hit.analyteCode || "").trim();
  if (!analyte || IDENTITY_FORBIDDEN.has(analyte)) {
    return { analyteCode: null, ignored: false, unitFactor: null, unitOffset: null, source: "none" };
  }
  return {
    analyteCode: analyte,
    ignored: false,
    unitFactor: hit.unitFactor ?? null,
    unitOffset: hit.unitOffset ?? null,
    source: "device-type",
  };
}

export type EffectiveCodeRow = {
  deviceCode: string;
  analyteCode: string;
  serviceCode?: string;
  unitFactor?: number;
  unitOffset?: number;
  deviceUnit?: string;
  deviceName?: string;
  needsReview?: boolean;
  ignored?: boolean;
  orderable?: boolean;
  source: "clinic" | "device-type";
};

function rowFromDefault(e: DeviceTypeCode): EffectiveCodeRow | null {
  const deviceCode = e.deviceCode.trim();
  if (!deviceCode || deviceCode.includes(",")) return null;
  const ignored = Boolean(e.ignored) || e.analyteCode === "IGNORE" || e.analyteCode === "__IGNORE__";
  const analyteCode = ignored ? "IGNORE" : (e.analyteCode || "").trim();
  if (!analyteCode) return null;
  return {
    deviceCode,
    analyteCode,
    serviceCode: e.serviceCode || undefined,
    unitFactor: e.unitFactor ?? undefined,
    unitOffset: e.unitOffset ?? undefined,
    deviceUnit: e.deviceUnit || undefined,
    deviceName: e.deviceName || undefined,
    needsReview: Boolean(e.needsReview) && !ignored,
    ignored,
    orderable: ignored ? false : e.orderable !== false,
    source: "device-type",
  };
}

/** Clinic rows replace device-type defaults for the same device code. Comma-joined codes are dropped. */
export function mergeEffectiveCodeMap(
  defaults: DeviceTypeCode[],
  clinic: Array<Omit<EffectiveCodeRow, "source">>,
): EffectiveCodeRow[] {
  const by = new Map<string, EffectiveCodeRow>();
  for (const d of defaults) {
    const row = rowFromDefault(d);
    if (row) by.set(row.deviceCode.toUpperCase(), row);
  }
  for (const c of clinic) {
    const deviceCode = c.deviceCode.trim();
    if (!deviceCode || deviceCode.includes(",")) continue;
    by.set(deviceCode.toUpperCase(), {
      deviceCode,
      analyteCode: c.analyteCode,
      serviceCode: c.serviceCode,
      unitFactor: c.unitFactor,
      unitOffset: c.unitOffset,
      deviceUnit: c.deviceUnit,
      deviceName: c.deviceName,
      needsReview: c.needsReview,
      ignored: c.ignored,
      orderable: c.orderable !== false,
      source: "clinic",
    });
  }
  return [...by.values()];
}

export function lookupEffectiveCode(rows: EffectiveCodeRow[], deviceCode: string): EffectiveCodeRow | null {
  const code = deviceCode.trim().toUpperCase();
  if (!code || code.includes(",")) return null;
  return rows.find((r) => r.deviceCode.toUpperCase() === code) ?? null;
}

export type RawDeviceMatch = {
  deviceName?: string | null;
  vendor?: string | null;
  model?: string | null;
  protocol?: string | null;
};

export type DeviceMatchCandidate = {
  id: string;
  name: string;
  deviceTypeId?: string | null;
  vendor?: string | null;
  model?: string | null;
  protocol?: string | null;
};

export type DeviceMatch =
  | { kind: "matched"; deviceId: string }
  | { kind: "ambiguous" }
  | { kind: "none" };

function norm(s: string | null | undefined): string {
  return (s ?? "").trim().toLowerCase();
}

/** Bind a raw row to one lis_device. Name wins. Otherwise a unique device type. */
export function matchRawToDevice(raw: RawDeviceMatch, devices: DeviceMatchCandidate[]): DeviceMatch {
  const name = norm(raw.deviceName);
  if (name) {
    const byName = devices.filter((d) => norm(d.name) === name || norm(d.name) === name.replace(/-tcp$|-hl7$/, ""));
    const unique = new Set(byName.map((d) => d.id));
    if (unique.size === 1) return { kind: "matched", deviceId: byName[0]!.id };
    if (unique.size > 1) return { kind: "ambiguous" };
  }
  const typeId = inferDeviceTypeId({
    name: raw.deviceName,
    vendor: raw.vendor,
    model: raw.model,
    protocol: raw.protocol,
    device: raw.deviceName,
  });
  if (!typeId) return { kind: "none" };
  const byType = devices.filter((d) => {
    if (d.deviceTypeId && d.deviceTypeId === typeId) return true;
    return (
      inferDeviceTypeId({
        name: d.name,
        vendor: d.vendor,
        model: d.model,
        protocol: d.protocol,
        deviceTypeId: d.deviceTypeId,
      }) === typeId
    );
  });
  const ids = new Set(byType.map((d) => d.id));
  if (ids.size === 1) return { kind: "matched", deviceId: byType[0]!.id };
  if (ids.size > 1) return { kind: "ambiguous" };
  return { kind: "none" };
}

/** Sample accession without the old per-row `|relink:` suffix. */
export function sampleAccession(sampleKey: string | null | undefined): string {
  const s = (sampleKey ?? "").trim();
  const i = s.indexOf("|relink:");
  return (i >= 0 ? s.slice(0, i) : s).trim();
}

export type SampleGroupInput = {
  sampleKey?: string | null;
  lisDeviceId?: string | null;
  deviceName?: string | null;
  connectorId?: string | null;
  receivedAt?: Date | string | null;
};

/**
 * A reused accession on another analyzer or another Asia/Baku day is a different sample.
 * A plain string still returns only the accession (callers that already stripped the suffix).
 */
export function sampleGroupKey(sampleKeyOrRow: string | null | undefined | SampleGroupInput): string {
  if (sampleKeyOrRow && typeof sampleKeyOrRow === "object") {
    const accession = sampleAccession(sampleKeyOrRow.sampleKey);
    // Listener name (then connector) is shared by rows that already have lisDeviceId
    // and rows that do not. The id alone would split one sample into two groups.
    const device = (sampleKeyOrRow.deviceName || sampleKeyOrRow.connectorId || sampleKeyOrRow.lisDeviceId || "")
      .trim()
      .toLowerCase();
    const at = sampleKeyOrRow.receivedAt;
    const day = at ? bakuDateKey(at instanceof Date ? at : new Date(at)) : "";
    return [accession, device, day].join("\t");
  }
  return sampleAccession(sampleKeyOrRow);
}
