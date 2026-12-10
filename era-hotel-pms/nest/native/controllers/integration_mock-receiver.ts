import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent } from "../../bridge";
const KNOWN_EVENTS = [
  'SATELLITE_HOTEL_RESERVATION_COMPLETED',
  'SATELLITE_HOTEL_NIGHT_AUDIT_CLOSED',
  'SATELLITE_HOTEL_FOLIO_CHARGE_POSTED',
  'SATELLITE_HOTEL_FOLIO_PAYMENT_RECEIVED',
  'SATELLITE_HOTEL_FOLIO_CHARGE_VOIDED',
] as const;

@Controller()
export class IntegrationMockReceiverController {
  @Post("api/integration/mock-receiver")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  if (process.env.NODE_ENV === 'production') {
    throw new HttpException({ error: 'Not available in production' }, 404);
  }
  const body = ((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body)) as { eventType?: string; correlationId?: string };
  const eventType = body.eventType ?? 'UNKNOWN';
  const known = KNOWN_EVENTS.includes(eventType as (typeof KNOWN_EVENTS)[number]);
  console.log(
    `[mock-receiver] ${eventType} correlation=${body.correlationId ?? '—'}`,
    JSON.stringify(body, null, 2),
  );
  return {
    received: true,
    known,
    eventType,
    at: new Date().toISOString(),
  };
    });
  }
}
