import { Controller, Get, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { z } from "zod";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from "@/lib/serialize";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { ScanPolicyError } from "@/lib/identity/scan-policy";
import { listGuestDocumentScans, saveGuestDocumentScans } from "@/lib/identity/scan-store.service";

const bodySchema = z.object({
  guestId: z.string().uuid(),
  pages: z
    .array(
      z.object({
        contentType: z.string().min(1).max(80),
        base64: z.string().min(1).max(12_000_000),
        fileName: z.string().max(180).optional(),
        role: z.enum(["PAGE", "VISA"]).optional(),
        pageIndex: z.number().int().min(0).max(20).optional(),
      }),
    )
    .min(1)
    .max(8),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class IdentityScansController {
  @Get("api/identity-scans")
  @HttpCode(200)
  list(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.GUESTS_READ);
      const guestId = z.string().uuid().parse(httpReq.query.guestId);
      return serialize(await listGuestDocumentScans(guestId));
    });
  }

  @Post("api/identity-scans")
  @HttpCode(201)
  save(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.GUESTS_WRITE);
      const body = bodySchema.parse(httpReq.body ?? {});
      try {
        const rows = await saveGuestDocumentScans({
          organizationId: session.organizationId,
          guestId: body.guestId,
          pages: body.pages,
        });
        return serialize(rows);
      } catch (err) {
        if (err instanceof ScanPolicyError) {
          throw new HttpException({ error: err.message, code: err.code }, 400);
        }
        throw err;
      }
    });
  }
}
