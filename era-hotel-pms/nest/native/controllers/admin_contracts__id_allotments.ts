import { Controller, Delete, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { deleteContractAllotment, listContractAllotments, upsertContractAllotment } from '@/lib/services/contract-allotment.service';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  roomTypeId: z.string().uuid(),
  validFrom: z.coerce.date(),
  validTo: z.coerce.date(),
  nightlyQuota: z.number().int().positive(),
  releaseDays: z.number().int().nonnegative().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminContractsIdAllotmentsController {
  @Get("api/admin/contracts/:id/allotments")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataRead(session, PERMISSIONS.ALLOTMENT_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const { id } = httpReq.params;
    return serialize(await listContractAllotments(id));
  
    });
    }

  @Post("api/admin/contracts/:id/allotments")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.ALLOTMENT_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const { id } = httpReq.params;
    const body = upsertSchema.parse(httpReq.body);
    const row = await upsertContractAllotment({ ...body, salesContractId: id });
    return serialize(row);
  
    });
    }

  @Delete("api/admin/contracts/:id/allotments")
  @HttpCode(200)
  delete_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.ALLOTMENT_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const url = requestUrl;
    const allotmentId = url.searchParams.get('allotmentId');
    if (!allotmentId) throw new Error('allotmentId query param required');
    await deleteContractAllotment(allotmentId);
    return { deleted: true };
  
    });
    }
}
