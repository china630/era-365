import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { z } from 'zod';
import { listCheckedOutReservationIds } from '@/lib/services/reservation.service';
import { enterRequestTenant } from '@/lib/request-organization';
import { getSecret } from "@era/satellite-kit/secrets";
const bodySchema = z.object({
  organizationId: z.string().min(1),
  reservationIds: z.array(z.string().min(1)).max(200),
});

function assertServiceToken(request: Request): boolean {
  const expected = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
  if (!expected) return false;
  const auth = request.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return token === expected;
}

/** Which of these reservations are already CHECKED_OUT. Planned date is ignored. */

@Controller()
export class InternalV1ReservationsCheckedOutController {
  @Post("api/internal/v1/reservations/checked-out")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  if (!assertServiceToken({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() })) {
    throw new HttpException({ error: 'Unauthorized' }, 401);
  }
  const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
  enterRequestTenant(body.organizationId);
  const ids = await listCheckedOutReservationIds(body.reservationIds);
  return { ids };
    });
  }
}
