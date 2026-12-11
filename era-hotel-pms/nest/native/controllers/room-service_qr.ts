import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";


@Controller()
@UseGuards(HotelStaffGuard)
export class RoomServiceQrController {
  @Get("api/room-service/qr")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    if (!(session)) throw new HttpException({ error: "Unauthorized" }, 401);
    const url = requestUrl;
    const roomId = url.searchParams.get("roomId") ?? "demo-room";
    const tableCode = url.searchParams.get("tableCode") ?? `RS-${roomId}`;
    return {
      roomId,
      tableCode,
      fbPosTicketUrl: `/api/tickets/room-service?tableCode=${encodeURIComponent(tableCode)}`,
      qrPayload: `era-fb://room-service/${tableCode}`,
    };
    });
  }
}
