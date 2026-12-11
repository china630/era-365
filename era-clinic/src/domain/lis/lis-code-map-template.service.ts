import { readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { LisConnectorServiceError } from "@/domain/lis/lis-connector-register.service";

const TEMPLATES_REL = path.join("prisma", "seed-data", "lis-code-map-templates");
export const IGNORED_ANALYTE = "IGNORE";

export type CodeMapTemplateEntry = {
  deviceCode: string;
  deviceName?: string | null;
  analyteCode?: string | null;
  serviceCode?: string | null;
  deviceUnit?: string | null;
  catalogUnit?: string | null;
  unitFactor?: number | null;
  unitOffset?: number | null;
  needsReview?: boolean;
  ignored?: boolean;
  orderable?: boolean;
};

export type CodeMapTemplate = {
  key: string;
  version: string;
  vendor: string;
  model: string;
  driver: string;
  protocol?: string;
  sources?: string[];
  entries: CodeMapTemplateEntry[];
};

export type CodeMapTemplateSummary = {
  key: string;
  version: string;
  vendor: string;
  model: string;
  driver: string;
  codes: number;
  mapped: number;
  needsReview: number;
  ignored: number;
};

function templatesDir(): string {
  return path.join(process.cwd(), TEMPLATES_REL);
}

export function loadCodeMapTemplates(): CodeMapTemplate[] {
  const indexPath = path.join(templatesDir(), "index.json");
  const index = JSON.parse(readFileSync(indexPath, "utf8")) as {
    templates: Array<{ key: string; file: string }>;
  };
  return index.templates.map((row) =>
    JSON.parse(readFileSync(path.join(templatesDir(), row.file), "utf8")) as CodeMapTemplate,
  );
}

export function summarizeTemplate(t: CodeMapTemplate): CodeMapTemplateSummary {
  const mapped = t.entries.filter((e) => !e.ignored && e.analyteCode);
  return {
    key: t.key,
    version: t.version,
    vendor: t.vendor,
    model: t.model,
    driver: t.driver,
    codes: t.entries.length,
    mapped: mapped.length,
    needsReview: mapped.filter((e) => e.needsReview).length,
    ignored: t.entries.filter((e) => e.ignored).length,
  };
}

export function listCodeMapTemplateSummaries(): CodeMapTemplateSummary[] {
  return loadCodeMapTemplates().map(summarizeTemplate);
}

export async function listOrgLisDevices(organizationId: string) {
  return prisma.lisDevice.findMany({
    where: { organizationId, active: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      vendor: true,
      model: true,
      connectorId: true,
      templateKey: true,
    },
  });
}

export async function applyCodeMapTemplate(params: {
  organizationId: string;
  actorUserId: string;
  deviceId: string;
  templateKey: string;
}): Promise<{ upserted: number; templateKey: string; templateVersion: string; rematchedCount: number }> {
  const templates = loadCodeMapTemplates();
  const template = templates.find((t) => t.key === params.templateKey);
  if (!template) {
    throw new LisConnectorServiceError("template_not_found", 404, "Code-map template not found");
  }
  const device = await prisma.lisDevice.findFirst({
    where: { id: params.deviceId, organizationId: params.organizationId },
    select: { id: true, profileVersion: true, connector: { select: { status: true } } },
  });
  if (!device) throw new LisConnectorServiceError("device_not_found", 409, "Device not found");

  const maps: Array<{ deviceCode: string; analyteCode: string }> = [];
  await prisma.$transaction(async (tx) => {
    for (const entry of template.entries) {
      const deviceCode = (entry.deviceCode || "").trim();
      if (!deviceCode) continue;
      const ignored = Boolean(entry.ignored);
      const analyteCode = ignored ? IGNORED_ANALYTE : (entry.analyteCode || "").trim();
      if (!analyteCode) continue;
      const data = {
        deviceName: entry.deviceName?.trim() || null,
        deviceUnit: entry.deviceUnit?.trim() || null,
        analyteCode,
        serviceCode: entry.serviceCode?.trim() || null,
        unitFactor: entry.unitFactor ?? null,
        unitOffset: entry.unitOffset ?? null,
        needsReview: Boolean(entry.needsReview) && !ignored,
        state: ignored ? "IGNORED" : entry.needsReview ? "DRAFT" : "CONFIRMED",
        orderable: ignored ? false : entry.orderable !== false,
      };
      await tx.lisCodeMap.upsert({
        where: { deviceId_deviceCode: { deviceId: device.id, deviceCode } },
        create: { organizationId: params.organizationId, deviceId: device.id, deviceCode, ...data },
        update: data,
      });
      maps.push({ deviceCode, analyteCode });
    }
    await tx.lisDevice.update({
      where: { id: device.id },
      data: {
        profileVersion: device.profileVersion + 1,
        templateKey: template.key,
        templateVersion: template.version,
      },
    });
  });

  await recordClinicAudit({ userId: params.actorUserId }, "LisDevice", device.id, "code_map_template_applied", {
    templateKey: template.key,
    templateVersion: template.version,
    upserted: maps.length,
  });

  const { rematchUnrecognizedAfterCodeMaps } = await import("@/domain/lab/lab-device-results.service");
  const rematchedCount = await rematchUnrecognizedAfterCodeMaps(
    params.organizationId,
    device.id,
    maps.filter((m) => m.analyteCode !== IGNORED_ANALYTE),
  );
  return {
    upserted: maps.length,
    templateKey: template.key,
    templateVersion: template.version,
    rematchedCount,
  };
}
