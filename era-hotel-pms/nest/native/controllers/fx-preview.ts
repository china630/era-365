import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from "zod";
import { financeFxPreview } from "@era/satellite-kit";
const querySchema = z.object({
  from: z.string().min(3),
  amount: z.coerce.number().min(0),
  to: z.string().optional(),
  date: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FxPreviewController {
  @Get("api/fx-preview")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    if (!(session)) throw new HttpException({ error: "Unauthorized" }, 401);
    const url = requestUrl;
    const params = querySchema.parse({
      from: url.searchParams.get("from"),
      amount: url.searchParams.get("amount") ?? "100",
      to: url.searchParams.get("to") ?? undefined,
      date: url.searchParams.get("date") ?? undefined,
    });
    const preview = await financeFxPreview(params, {
      authHeader: nestHeader(httpReq, "authorization"),
    });
    return preview;
    });
  }
}
