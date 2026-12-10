/** Admin CRUD + sync for HotelSellablePackage (gate hotel_medical_sanatorium). */
import { Controller, Get, HttpCode, Patch, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import {
  listSellablePackages,
  syncSellablePackagesFromClinic,
  updateSellablePackage,
  countActiveMedicalPackages,
} from '@/lib/services/hotel-sellable-package.service';
import { requireSanatoriumModule } from '@/lib/sanatorium-module';
import { requestOrganizationId } from '@/lib/request-organization';

const patchSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  family: z.enum(['MEDICAL', 'INFOTUR']).optional(),
  active: z.boolean().optional(),
  ratePlanId: z.string().uuid().nullable().optional(),
  minNights: z.number().int().positive().nullable().optional(),
  maxNights: z.number().int().positive().nullable().optional(),
  durationDays: z.number().int().positive().nullable().optional(),
  sortOrder: z.number().int().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminSanatoriumPackagesController {
  @Get('api/admin/sanatorium-packages')
  @HttpCode(200)
  list(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
        assertPermission(session, PERMISSIONS.PRICING_ADMIN);
        await requireSanatoriumModule(requestOrganizationId());
        const items = await listSellablePackages();
        const activeMedical = await countActiveMedicalPackages();
        return serialize({ items, activeMedical });
    });
  }

  @Post('api/admin/sanatorium-packages/sync')
  @HttpCode(200)
  sync(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
        assertPermission(session, PERMISSIONS.PRICING_ADMIN);
        await requireSanatoriumModule(requestOrganizationId());
        const result = await syncSellablePackagesFromClinic();
        return serialize(result);
    });
  }

  @Patch('api/admin/sanatorium-packages/:id')
  @HttpCode(200)
  patch(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
        assertPermission(session, PERMISSIONS.PRICING_ADMIN);
        await requireSanatoriumModule(requestOrganizationId());
        const id = String(httpReq.params.id ?? '');
        const body = patchSchema.parse(httpReq.body);
        const row = await updateSellablePackage(id, body);
        return serialize(row);
    });
  }
}
