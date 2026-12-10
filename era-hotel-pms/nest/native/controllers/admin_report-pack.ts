import { Controller, Get, HttpCode, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { updateHotelProfilePolicyJson } from '@/lib/services/report-pack.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { REPORT_CATALOG, upgradeLegacyNightAuditPack } from '@/lib/reports/catalog';

const DEFAULT_NAFTA_SLUGS = [
  'daily-management',
  'trial-balance-period',
  'cash-report',
  'monthly-daily-analysis',
  'in-house',
  'annual-occupancy',
  'folio-transactions',
  'department-revenues',
  'police-list',
] as const;

function allowedSlugsSet(): Set<string> {
  return new Set(REPORT_CATALOG.map((r) => r.slug));
}

function uniquePreserveOrder(xs: string[]): string[] {
  return Array.from(new Set(xs));
}

function tryParsePolicyJson(raw: string | null | undefined): unknown {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return {};
  }
}

const putSchema = z.object({
  enabled: z.boolean().optional(),
  slugs: z.array(z.string()).optional(),
  reportIds: z.array(z.string()).optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminReportPackController {
  @Get("api/admin/report-pack")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.USERS_MANAGE);

    const { ensureHotelProfile } = await import('@/lib/services/hotel.service');
    const profile = await ensureHotelProfile();

    const policy = tryParsePolicyJson(profile.policyJson);
    const pack = (policy as any)?.nightAuditReportPack;

    const allowed = allowedSlugsSet();

    const rawEnabled = typeof pack?.enabled === 'boolean' ? (pack.enabled as boolean) : true;
    const storedSlugs = Array.isArray(pack?.slugs) ? (pack.slugs as string[]) : [...DEFAULT_NAFTA_SLUGS];
    const upgraded = upgradeLegacyNightAuditPack(storedSlugs);
    if (upgraded.changed && pack?.enabled !== false) {
      const nextPolicy = {
        ...(policy as Record<string, unknown>),
        nightAuditReportPack: { enabled: true, slugs: upgraded.slugs },
      };
      await updateHotelProfilePolicyJson(profile.id, JSON.stringify(nextPolicy));
    }

    const nextSlugs = uniquePreserveOrder(upgraded.slugs);
    const unknown = nextSlugs.find((s) => !allowed.has(s));
    if (unknown) {
      return serialize({ enabled: true, slugs: [...DEFAULT_NAFTA_SLUGS], reportIds: [...DEFAULT_NAFTA_SLUGS] });
    }

    const enabled = rawEnabled && nextSlugs.length > 0;
    const slugs = enabled ? nextSlugs : [];

    return serialize({ enabled, slugs, reportIds: slugs });
  
    });
    }

  @Put("api/admin/report-pack")
  @HttpCode(200)
  put_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.USERS_MANAGE);

    const body = putSchema.parse(httpReq.body);
    const allowed = allowedSlugsSet();

    const rawSlugs = body.slugs ?? body.reportIds ?? [];
    const slugsUnique = uniquePreserveOrder(rawSlugs);

    const unknown = slugsUnique.find((s) => !allowed.has(s));
    if (unknown) throw new Error(`Unknown report slug: ${unknown}`);

    const enabled = body.enabled ?? slugsUnique.length > 0;
    const nextSlugs = enabled ? slugsUnique : [];

    const { ensureHotelProfile } = await import('@/lib/services/hotel.service');
    const profile = await ensureHotelProfile();

    const policy = tryParsePolicyJson(profile.policyJson);
    const nextPolicy = {
      ...(policy as Record<string, unknown>),
      nightAuditReportPack: {
        enabled,
        slugs: nextSlugs,
      },
    };

    await updateHotelProfilePolicyJson(profile.id, JSON.stringify(nextPolicy));

    return serialize({ enabled, slugs: nextSlugs, reportIds: nextSlugs });
  
    });
    }
}
