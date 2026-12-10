import { Controller, HttpCode, Get, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { getHotelProfile, upsertHotelProfile } from '@/lib/services/hotel.service';
import { assertAnyPermission, assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { resolveCpLetterheadLocks } from '@/lib/services/cp-letterhead-locks';
const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((v) => (v === undefined ? undefined : v === null || v.trim() === '' ? null : v.trim()));

const schema = z.object({
  name: z.string().min(1),
  currency: z.string().optional(),
  timezone: z.string().optional(),
  propertyCode: z.string().min(1).optional(),
  roomCapacity: z.number().int().min(0).optional(),
  bedCapacity: z.number().int().min(0).nullish(),
  printName: optionalText(200),
  address: optionalText(500),
  phone: optionalText(60),
  email: optionalText(200).refine((v) => v == null || z.string().email().safeParse(v).success, {
    message: 'Invalid email',
  }),
  website: optionalText(200),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HotelProfileController {
  @Get("api/hotel/profile")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertAnyPermission(session, [
      PERMISSIONS.RESERVATIONS_READ,
      PERMISSIONS.HOTEL_PROFILE,
      PERMISSIONS.REPORTS_READ,
    ]);
    const profile = await getHotelProfile();
    const controlPlane = await resolveCpLetterheadLocks();
    return serialize({ ...(profile ?? {}), controlPlane });
    });
  }

  @Put("api/hotel/profile")
  @HttpCode(200)
  put_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOTEL_PROFILE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const locks = await resolveCpLetterheadLocks();
    const next = { ...body };
    // CP-ORG-PROFILE-01: strip legal chrome fields owned by orch when Sync cache present.
    if (locks.address) next.address = undefined;
    if (locks.phone) next.phone = undefined;
    if (locks.email) next.email = undefined;
    if (locks.website) next.website = undefined;
    const profile = await upsertHotelProfile(next);
    const controlPlane = locks;
    return serialize({ ...(profile ?? {}), controlPlane });
    });
  }
}
