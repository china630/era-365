import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listMinibarItems, postMinibar, listMinibarOpsBoard, createMinibarCatalogItem } from '@/lib/services/wave-b-master.service';
import { toDecimal } from '@/lib/decimal';
const postSchema = z.object({
  roomId: z.string().uuid(),
  itemId: z.string().uuid(),
  qty: z.number().int().min(1).default(1),
  reservationId: z.string().uuid().optional(),
});

const itemSchema = z.object({
  code: z.string(),
  name: z.string(),
  price: z.number().positive(),
  financeSku: z.string().min(1).nullable().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingMinibarController {
  @Get("api/housekeeping/minibar")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const items = await listMinibarItems();
    const { rooms, postings } = await listMinibarOpsBoard();
    return serialize({ items, rooms, postings });
    });
  }

  @Post("api/housekeeping/minibar")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (body.code && body.name) {
      const parsed = itemSchema.parse(body);
      const item = await createMinibarCatalogItem({
        code: parsed.code,
        name: parsed.name,
        price: toDecimal(parsed.price),
        financeSku: parsed.financeSku?.trim() || null,
      });
      return serialize(item);
    }
    const parsed = postSchema.parse(body);
    return serialize(await postMinibar(parsed));
    });
  }
}
