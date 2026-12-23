import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@era365/database";
import {
  parseOrgFiscalSettings,
  resolveOrgFiscalSettings,
  type OrgFiscalSettings,
} from "@era/fiscal";
import { PrismaService } from "../prisma/prisma.service";
import { PatchFiscalOrgSettingsDto } from "./dto/patch-fiscal-org-settings.dto";

@Injectable()
export class FiscalOrgSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(organizationId: string): Promise<Required<OrgFiscalSettings>> {
    const settings = await this.readFiscalBlob(organizationId);
    return resolveOrgFiscalSettings(settings);
  }

  async patch(
    organizationId: string,
    dto: PatchFiscalOrgSettingsDto,
  ): Promise<Required<OrgFiscalSettings>> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    if (!org) throw new NotFoundException("Organization not found");
    const root =
      org.settings && typeof org.settings === "object" && !Array.isArray(org.settings)
        ? ({ ...(org.settings as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const fiscal = {
      ...parseOrgFiscalSettings(root.fiscal),
      ...(dto.depositFiscalMode ? { depositFiscalMode: dto.depositFiscalMode } : {}),
      ...(dto.mixedTenderReceiptMode
        ? { mixedTenderReceiptMode: dto.mixedTenderReceiptMode }
        : {}),
    };
    root.fiscal = fiscal;
    await this.prisma.organization.update({
      where: { id: organizationId },
      data: { settings: root as Prisma.InputJsonValue },
    });
    return resolveOrgFiscalSettings(fiscal);
  }

  async readFiscalBlob(organizationId: string): Promise<OrgFiscalSettings> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    if (!org) throw new NotFoundException("Organization not found");
    const root =
      org.settings && typeof org.settings === "object" && !Array.isArray(org.settings)
        ? (org.settings as Record<string, unknown>)
        : {};
    return parseOrgFiscalSettings(root.fiscal);
  }
}