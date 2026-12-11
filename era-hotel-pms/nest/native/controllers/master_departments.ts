import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createDepartment, listDepartments } from '@/lib/services/master-data.service';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
const cashPoint = z.enum(['HOTEL', 'FNB_POS', 'CLINIC', 'RETAIL']).nullable().optional();

const schema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  cashPoint,
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterDepartmentsController {
  @Get("api/master/departments")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataRead(session, PERMISSIONS.DEPARTMENTS_ADMIN);
    return serialize(await listDepartments());
    });
  }

  @Post("api/master/departments")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataWrite(session, PERMISSIONS.DEPARTMENTS_ADMIN);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await createDepartment(body));
    });
  }
}
