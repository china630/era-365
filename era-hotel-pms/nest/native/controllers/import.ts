import { Controller, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { hotelNestSession, withHotelStaffHttp } from "../../bridge";
import { listImportEntities } from '@/lib/import/adapters';
import { assertHotelImportAccess } from '@/lib/import/auth';


@Controller()
export class ImportController {
  @Get("api/import")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withHotelStaffHttp(httpReq, async () => {


  
    await assertHotelImportAccess(await hotelNestSession(httpReq));
    return listImportEntities();
    });
  }
}
