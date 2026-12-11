import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { assertNoCardData } from '@/lib/payments/card-data';
import { acceptPaymentWebhook, readMockCheckout, submitMockCheckout, webhookOrganizationId } from '@/lib/payments/service';
import { readPaymentToken } from '@/lib/payments/token';
import { runWithHotelTenant } from '../../bridge';

const paySchema = z.object({ action: z.literal('pay') }).strict();

const webhookSchema = z
  .object({
    organizationId: z.string().uuid(),
    externalRef: z.string().min(8).max(80),
    status: z.enum(['authorized', 'captured', 'failed', 'expired', 'voided', 'refunded']),
    amount: z.number().positive(),
  })
  .strict();

function notFound(): never {
  const err = new Error('Payment link was not found');
  (err as Error & { status: number; code: string }).status = 404;
  (err as Error & { status: number; code: string }).code = 'PAYMENT_LINK_NOT_FOUND';
  throw err;
}

@Controller()
export class PublicPaymentsController {
  @Get('api/public/payments/mock/:intentId')
  @HttpCode(200)
  getMock(@Param('intentId') intentId: string, @Query('t') token: string) {
    const parsed = readPaymentToken(token ?? '', Date.now());
    if (!parsed || parsed.intentId !== intentId) notFound();
    return runWithHotelTenant({ organizationId: parsed.organizationId }, () => readMockCheckout(token));
  }

  @Post('api/public/payments/mock/:intentId')
  @HttpCode(200)
  postMock(@Param('intentId') intentId: string, @Query('t') token: string, @Body() body: unknown) {
    assertNoCardData(body);
    const parsed = readPaymentToken(token ?? '', Date.now());
    if (!parsed || parsed.intentId !== intentId) notFound();
    paySchema.parse(body);
    return runWithHotelTenant({ organizationId: parsed.organizationId }, () => submitMockCheckout(token));
  }

  @Post('api/public/payments/webhook')
  @HttpCode(200)
  webhook(@Body() body: unknown, @Headers('x-era-payment-signature') signature?: string) {
    assertNoCardData(body);
    const organizationId = webhookOrganizationId(body);
    if (!organizationId) notFound();
    const parsed = webhookSchema.parse(body);
    return runWithHotelTenant({ organizationId }, () => acceptPaymentWebhook(parsed, signature ?? ''));
  }
}
