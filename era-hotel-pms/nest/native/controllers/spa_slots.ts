import { Controller, HttpException, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from "zod";
import { requireHotelModule } from "@/lib/hotel-module-gate";
import { createBookingSlot } from "@/integration/control-plane-platform.client";
const bodySchema = z.object({
  resourceKey: z.string().min(1).max(64).default("spa-cabin-1"),
  resourceName: z.string().max(256).optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  capacity: z.number().int().min(1).max(32).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class SpaSlotsController {
  @Post("api/spa/slots")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
    await requireHotelModule("hotel_spa_scheduling", session.organizationId);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));

    const slot = await createBookingSlot(
      {
        resourceKey: body.resourceKey,
        resourceName: body.resourceName ?? `SPA ${body.resourceKey}`,
        startsAt: body.startsAt,
        endsAt: body.endsAt,
        capacity: body.capacity ?? 1,
      },
      { organizationId: session.organizationId },
    );

    return slot;
    });
  }
}
