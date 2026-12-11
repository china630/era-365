import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import type { SatelliteStaffSessionPayload } from '@era/satellite-kit';
import { z } from 'zod';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertPermission } from '@/lib/auth/require';
import { assertNoCardData } from '@/lib/payments/card-data';
import {
  capturePaymentIntent,
  createPaymentIntent,
  listPaymentIntents,
  refundPaymentIntent,
  simulateMockPayment,
  voidPaymentIntent,
} from '@/lib/payments/service';
import { HOTEL_PAYMENT_MODES } from '@/lib/payments/types';
import { serialize } from '@/lib/serialize';
import { Staff } from '../decorators/staff-session.decorator';
import { HotelStaffGuard } from '../guards/staff.guard';
import { withHotelTenant } from '../tenant';

const createSchema = z
  .object({
    mode: z.enum(HOTEL_PAYMENT_MODES),
    amount: z.number().positive(),
    currency: z.string().min(3).max(3).optional(),
    folioId: z.string().uuid().nullish(),
    idempotencyKey: z.string().min(8).max(80).optional(),
  })
  .strict();

const captureSchema = z.object({ amount: z.number().positive().optional() }).strict();
const refundSchema = z
  .object({
    amount: z.number().positive().optional(),
    reason: z.string().min(3).max(240),
  })
  .strict();

@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdPaymentIntentsController {
  @Get('api/reservations/:id/payment-intents')
  @HttpCode(200)
  list(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.FOLIO_READ);
      return serialize(await listPaymentIntents(id));
    });
  }

  @Post('api/reservations/:id/payment-intents')
  @HttpCode(201)
  create(@Param('id') id: string, @Body() body: unknown, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
      assertNoCardData(body);
      const parsed = createSchema.parse(body);
      return serialize(
        await createPaymentIntent(
          {
            reservationId: id,
            mode: parsed.mode,
            amount: parsed.amount,
            currency: parsed.currency,
            folioId: parsed.folioId,
            idempotencyKey: parsed.idempotencyKey,
          },
          { userId: session.sub },
        ),
      );
    });
  }

  @Post('api/reservations/:id/payment-intents/:intentId/capture')
  @HttpCode(200)
  capture(
    @Param('id') id: string,
    @Param('intentId') intentId: string,
    @Body() body: unknown,
    @Staff() session: SatelliteStaffSessionPayload,
  ) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
      assertNoCardData(body);
      const parsed = captureSchema.parse(body ?? {});
      return serialize(await capturePaymentIntent(id, intentId, parsed.amount, { userId: session.sub }));
    });
  }

  @Post('api/reservations/:id/payment-intents/:intentId/void')
  @HttpCode(200)
  voidIntent(@Param('id') id: string, @Param('intentId') intentId: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
      return serialize(await voidPaymentIntent(id, intentId, { userId: session.sub }));
    });
  }

  @Post('api/reservations/:id/payment-intents/:intentId/refund')
  @HttpCode(200)
  refund(
    @Param('id') id: string,
    @Param('intentId') intentId: string,
    @Body() body: unknown,
    @Staff() session: SatelliteStaffSessionPayload,
  ) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
      assertNoCardData(body);
      const parsed = refundSchema.parse(body);
      return serialize(await refundPaymentIntent(id, intentId, parsed.amount, parsed.reason, { userId: session.sub }));
    });
  }

  @Post('api/reservations/:id/payment-intents/:intentId/simulate')
  @HttpCode(200)
  simulate(@Param('id') id: string, @Param('intentId') intentId: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
      return serialize(await simulateMockPayment(id, intentId, { userId: session.sub }));
    });
  }
}
