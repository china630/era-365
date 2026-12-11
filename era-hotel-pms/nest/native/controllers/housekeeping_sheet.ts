import { Controller, HttpCode, Get, Req, UseGuards, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { sendBytes, sendJson } from "../../bridge";
import { todayBakuYmd } from '@era/satellite-kit/time';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { generateFloorSheet, generateAllFloorSheets, generateFloorSheetPdf } from '@/lib/services/hk-nafta.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingSheetController {
  @Get("api/housekeeping/sheet")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const sp = requestUrl.searchParams;
    const date = sp.get('date') ?? todayBakuYmd();
    if (sp.get('format') === 'pdf') {
      const rawLang = sp.get('lang');
      const lang = rawLang === 'en' || rawLang === 'ru' ? rawLang : 'az';
      const floorRaw = sp.get('floor');
      const floorNum = floorRaw == null || floorRaw === '' ? undefined : Number(floorRaw);
      const buf = await generateFloorSheetPdf(date, lang, Number.isFinite(floorNum) ? floorNum : undefined);
      return sendBytes(httpRes, Buffer.from(buf), {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="floor-sheet-${date}.pdf"`,
      });
    }
    if (sp.get('all') === '1') {
      return sendJson(httpRes, serialize(await generateAllFloorSheets(date)));
    }
    const floor = Number(sp.get('floor') ?? '2');
    return sendJson(httpRes, serialize(await generateFloorSheet(date, floor)));
    });
  }
}
