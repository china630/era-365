import { Controller, Get, HttpCode, HttpException, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { bakuDayBounds } from '@era/satellite-kit/time';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listAuditLogs } from '@/lib/satellite-audit';

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminAuditController {
  @Get("api/admin/audit")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.REPORTS_READ);
    const url = requestUrl;
    const entityType = url.searchParams.get('entityType') ?? 'HTTP_MUTATION';
    if (!entityType.trim()) {
      throw new HttpException({ error: 'entityType required' }, 400);
    }
    const entityId = url.searchParams.get('entityId') ?? undefined;
    const action = url.searchParams.get('action') ?? undefined;
    const userId = url.searchParams.get('userId') ?? undefined;
    const dateFromParam = url.searchParams.get('dateFrom');
    const dateToParam = url.searchParams.get('dateTo');
    const dateFrom =
      dateFromParam && /^\d{4}-\d{2}-\d{2}$/.test(dateFromParam)
        ? bakuDayBounds(dateFromParam).start
        : dateFromParam
          ? new Date(dateFromParam)
          : undefined;
    const dateTo =
      dateToParam && /^\d{4}-\d{2}-\d{2}$/.test(dateToParam)
        ? bakuDayBounds(dateToParam).end
        : dateToParam
          ? new Date(`${dateToParam}T23:59:59.999Z`)
          : undefined;
    const limit = Math.min(Number(url.searchParams.get('limit') ?? '100'), 500);
    const rows = await listAuditLogs({
      entityType,
      entityId,
      action,
      userId,
      dateFrom,
      dateTo,
      limit,
    });
    return rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        entityType: r.entityType,
        entityId: r.entityId,
        action: r.action,
        changes: JSON.parse(r.changesJson),
        createdAt: r.createdAt.toISOString(),
      }));
  
    });
    }
}
