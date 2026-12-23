import { readFileSync } from "node:fs";
import path from "node:path";
import { getDeviceType, inferDeviceTypeId, type DeviceTypeHint } from "@/domain/lis/lis-device-type";
import { normalizeDeviceObxName } from "@/domain/lis/lis-analyte-resolver";

export type PlatformAnalyteAliasRow = {
  vendor: string;
  model: string;
  protocol: string;
  keyKind: string;
  deviceCode: string | null;
  deviceNameNorm: string | null;
  analyteCode: string;
  deviceUnit: string | null;
  unitFactor: number | null;
  unitOffset: number | null;
  status: string;
};

let cached: PlatformAnalyteAliasRow[] | null = null;

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.trim().split(/\r?\n/);
  const header = lines.shift()?.split(",") ?? [];
  return lines
    .filter((l) => l.trim())
    .map((line) => {
      const cols: string[] = [];
      let cur = "";
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQ = !inQ;
          continue;
        }
        if (ch === "," && !inQ) {
          cols.push(cur);
          cur = "";
          continue;
        }
        cur += ch;
      }
      cols.push(cur);
      const row: Record<string, string> = {};
      header.forEach((h, idx) => {
        row[h.trim()] = cols[idx]?.trim() ?? "";
      });
      return row;
    });
}

function mapStatus(status: string, evidence: string): string {
  const ev = (evidence || "").toLowerCase();
  const st = (status || "").toLowerCase();
  if (st.includes("ignore") || st.includes("no_era")) return "IGNORED";
  if (ev === "assumed" || st.includes("proposed")) return "PROPOSED";
  return "ACTIVE";
}

function keyKind(row: Record<string, string>): string {
  if (row.device_code && row.device_name) return "code+name";
  if (row.device_name && !row.device_code) return "name";
  return "code";
}

function aliasesPath(): string {
  return path.join(process.cwd(), "prisma", "seed-data", "instrument-analyte-aliases.csv");
}

/** Platform alias rows from seed CSV (used when tenant DB alias table is empty). */
export function platformAnalyteAliasesFromSeed(): PlatformAnalyteAliasRow[] {
  if (cached) return cached;
  try {
    const raw = readFileSync(aliasesPath(), "utf8");
    const rows = parseCsv(raw);
    cached = rows
      .map((row) => {
        const status = mapStatus(row.status ?? "", row.evidence ?? "");
        const analyteCode =
          row.era_code === "__IGNORE__" || status === "IGNORED" ? "__IGNORE__" : row.era_code;
        if (!analyteCode) return null;
        const deviceNameNorm = row.device_name
          ? normalizeDeviceObxName(row.device_name)
          : null;
        return {
          vendor: row.vendor,
          model: row.model,
          protocol: row.protocol,
          keyKind: keyKind(row),
          deviceCode: row.device_code || null,
          deviceNameNorm,
          analyteCode,
          deviceUnit: row.device_unit || null,
          unitFactor: row.unit_factor ? Number(row.unit_factor) : null,
          unitOffset: row.unit_offset ? Number(row.unit_offset) : null,
          status,
        } satisfies PlatformAnalyteAliasRow;
      })
      .filter((r): r is PlatformAnalyteAliasRow => r != null);
    return cached;
  } catch {
    cached = [];
    return cached;
  }
}

export function matchPlatformAnalyteAlias(
  hint: DeviceTypeHint,
  deviceCode: string,
  nameNorm: string | null,
  aliases: readonly PlatformAnalyteAliasRow[],
): PlatformAnalyteAliasRow | null {
  const code = deviceCode.trim();
  const typeId = inferDeviceTypeId(hint);
  const type = getDeviceType(typeId);
  const vendor = (hint.vendor ?? "").trim();
  const model = (hint.model ?? "").trim();
  const protocol = (hint.protocol ?? "").trim();

  for (const a of aliases) {
    if (a.status === "REJECTED" || a.status === "IGNORED") continue;
    const aliasType = inferDeviceTypeId({ vendor: a.vendor, model: a.model, protocol: a.protocol });
    const sameType = Boolean(typeId && aliasType === typeId);
    const exactVendor = a.vendor === vendor && a.model === model && a.protocol === protocol;
    const aliasModelMatch =
      type != null &&
      a.vendor === type.vendor &&
      a.model === type.aliasModel &&
      a.protocol === type.aliasProtocol;
    if (!sameType && !exactVendor && !aliasModelMatch) continue;

    const kind = a.keyKind;
    const codeMatch = kind === "code" || kind === "code+name" ? (a.deviceCode || "") === code : true;
    const nameMatch =
      kind === "name" || kind === "code+name" ? Boolean(nameNorm && a.deviceNameNorm === nameNorm) : true;
    if (kind === "code" && !codeMatch) continue;
    if (kind === "name" && !nameMatch) continue;
    if (kind === "code+name" && !(codeMatch && nameMatch)) continue;
    return a;
  }
  return null;
}