import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { todayBakuYmd } from '@era/satellite-kit/time';
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { applyVisitOutcome, applySheetOutcome, clearSheetOutcome } from '@/lib/services/hk-nafta.service';
const schema = z.object({
  taskId: z.string().uuid().optional(),
  roomId: z.string().uuid().optional(),
  date: z.string().optional(),
  outcome: z.enum(['V', 'VC', 'OK', 'REFUSED', 'DND', 'SO']).optional(),
  clear: z.boolean().optional(),
});

function assertSheetDay(date: string) {
  if (date !== todayBakuYmd()) {
    throw new Error('Cannot edit a floor sheet that is not the business date');
  }
}

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingOutcomeController {
  @Post("api/housekeeping/outcome")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.roomId) {
      const date = body.date ?? todayBakuYmd();
      assertSheetDay(date);
      if (body.clear || !body.outcome) {
        return serialize(await clearSheetOutcome(body.roomId, date));
      }
      return serialize(await applySheetOutcome(body.roomId, date, body.outcome, { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }));
    }
    if (!body.taskId || !body.outcome) throw new Error('taskId or roomId required');
    return serialize(await applyVisitOutcome(body.taskId, body.outcome, { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }));
    });
  }
}
