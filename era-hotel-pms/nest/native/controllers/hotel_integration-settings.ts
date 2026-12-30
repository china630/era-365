import { Controller, HttpCode, Get, Patch, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { requestOrganizationId } from '@/lib/request-organization';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getOutboundSettings, saveIntegrationSettings, DEFAULT_OUTBOUND_SETTINGS, type OutboundSettings } from '@/lib/integration/integration-settings';
import { getMrzScanSettings, grantDefaultMrzScanRoles, saveMrzScanSettings } from '@/lib/integration/mrz-settings';
import { isPassportScanModuleActive } from '@/lib/mrz/module-active';
import {
  createCustomDomain,
  getSubscriptionSnapshotInternal,
} from '@/integration/control-plane-platform.client';
const patchSchema = z.object({
  enabled: z.boolean().optional(),
  realtime: z
    .object({
      chargePosted: z.boolean().optional(),
      paymentReceived: z.boolean().optional(),
      chargeVoided: z.boolean().optional(),
      reservationCompleted: z.boolean().optional(),
      invoiceIssued: z.boolean().optional(),
      paymentFiscalized: z.boolean().optional(),
    })
    .optional(),
  cityLedgerSnapshot: z.boolean().optional(),
  masterDataSync: z.boolean().optional(),
  nightAuditClosed: z.boolean().optional(),
  urls: z
    .object({
      default: z.string().optional(),
      nightAudit: z.string().optional(),
    })
    .optional(),
  requireZeroBalanceOnCheckout: z.boolean().optional(),
  customHostname: z.string().max(253).optional(),
  mrz: z.object({ enabled: z.boolean() }).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HotelIntegrationSettingsController {
  @Get("api/hotel/integration-settings")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.INTEGRATION_ADMIN);
    const settings = await getOutboundSettings();
    const organizationId = requestOrganizationId();
    let platformSubscription: unknown = null;
    if (organizationId) {
      try {
        platformSubscription = await getSubscriptionSnapshotInternal({ organizationId });
      } catch {
        platformSubscription = null;
      }
    }
    const mrz = await getMrzScanSettings();
    return serialize({ ...settings, platformSubscription, mrz });
    });
  }

  @Patch("api/hotel/integration-settings")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.INTEGRATION_ADMIN);
    const partial = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const { mrz: mrzPatch, customHostname, ...outboundPartial } = partial;
    const current = await getOutboundSettings();
    const merged: OutboundSettings = {
      ...current,
      ...outboundPartial,
      realtime: { ...current.realtime, ...outboundPartial.realtime },
      urls: { ...current.urls, ...outboundPartial.urls },
    };
    await saveIntegrationSettings(merged);
    if (mrzPatch) {
      const before = await getMrzScanSettings();
      await saveMrzScanSettings({ enabled: mrzPatch.enabled });
      if (!before.enabled && mrzPatch.enabled) {
        const organizationIdForGrant = requestOrganizationId();
        await grantDefaultMrzScanRoles(organizationIdForGrant);
      }
    }
    const organizationId = requestOrganizationId();
    if (organizationId && customHostname?.trim()) {
      try {
        await createCustomDomain(
          {
            hostname: customHostname.trim(),
            metadata: { source: 'hotel_integration_settings' },
          },
          { organizationId },
        );
      } catch {
        // optional custom domain
      }
    }
    const mrz = await getMrzScanSettings();
    return serialize({ ...merged, mrz });
    });
  }

  @Put("api/hotel/integration-settings")
  @HttpCode(200)
  put_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.INTEGRATION_ADMIN);
    const parsed = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const { mrz: mrzPatch, customHostname: _hostname, ...body } = parsed;
    void _hostname;
    const merged: OutboundSettings = {
      ...DEFAULT_OUTBOUND_SETTINGS,
      ...(await getOutboundSettings()),
      ...body,
      realtime: {
        ...DEFAULT_OUTBOUND_SETTINGS.realtime,
        ...(await getOutboundSettings()).realtime,
        ...body.realtime,
      },
      urls: {
        ...DEFAULT_OUTBOUND_SETTINGS.urls,
        ...(await getOutboundSettings()).urls,
        ...body.urls,
      },
    };
    await saveIntegrationSettings(merged);
    if (mrzPatch) {
      const before = await getMrzScanSettings();
      await saveMrzScanSettings({ enabled: mrzPatch.enabled });
      if (!before.enabled && mrzPatch.enabled) {
        await grantDefaultMrzScanRoles(requestOrganizationId());
      }
    }
    const mrz = await getMrzScanSettings();
    return serialize({ ...merged, mrz });
    });
  }

  @Get("api/hotel/mrz-scan-status")
  @HttpCode(200)
  get_mrz_status(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

        const mrz = await getMrzScanSettings();
        const moduleActive = await isPassportScanModuleActive(session.organizationId);
        return { enabled: mrz.enabled, moduleActive };
    });
  }
}
