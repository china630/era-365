import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { listFolios, postCharge, postPayment } from '@/lib/services/folio.service';
import { PAYMENT_CATEGORIES } from '@/lib/payment-category';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const chargeSchema = z.object({
  reservationId: z.string().uuid(),
  revenueCodeId: z.string().uuid(),
  amount: z.number(), // allow negative for DISCOUNT posts via API if needed
  qty: z.number().int().positive().optional(),
  description: z.string().min(1),
  folioType: z.enum(['GUEST', 'AGENCY', 'COMPANY']).optional(),
  reservationGuestId: z.string().uuid().optional(),
});

const paymentSchema = z
  .object({
    folioId: z.string().uuid().optional(),
    reservationId: z.string().uuid().optional(),
    revenueCodeId: z.string().uuid().optional(),
    paymentCategory: z.enum(PAYMENT_CATEGORIES).optional(),
    amount: z.number().positive(),
    paymentMethod: z.string().min(1).max(64),
    registerRef: z.string().optional(),
    bankReference: z.string().max(120).optional(),
    bankTerminalId: z.string().min(1).max(64).optional(),
    folioType: z.enum(['GUEST', 'AGENCY', 'COMPANY']).optional(),
    reservationGuestId: z.string().uuid().optional(),
        allowCredit: z.boolean().optional(),
  })
  .refine((row) => Boolean(row.folioId || row.reservationId), {
    message: 'folioId or reservationId is required',
  })
  .refine((row) => Boolean(row.folioId || row.revenueCodeId || row.paymentCategory), {
    message: 'revenueCodeId or paymentCategory is required for stay payment',
  });

@Controller()
@UseGuards(HotelStaffGuard)
export class FoliosController {
  @Get("api/folios")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const reservationId = requestUrl.searchParams.get('reservationId') ?? undefined;
    return serialize(await listFolios(reservationId));
    });
  }

  @Post("api/folios")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (body.folioId || (body.reservationId && body.paymentMethod)) {
      assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
      const data = paymentSchema.parse(body);
      let folioId = data.folioId;
      if (!folioId && data.reservationId) {
        if (data.paymentCategory) {
          const { postStayCategoryPayment } = await import('@/lib/services/booking-folio.service');
          const payment = await postStayCategoryPayment({
            reservationId: data.reservationId,
            paymentCategory: data.paymentCategory,
            amount: data.amount,
            paymentMethod: data.paymentMethod,
            registerRef: data.registerRef,
            bankReference: data.bankReference,
            bankTerminalId: data.bankTerminalId,
            folioType: data.folioType,
            reservationGuestId: data.reservationGuestId,
            createdByUserId: session?.sub,
            auditRequest: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          });
          return serialize(payment);
        }
        if (!data.revenueCodeId) throw new Error('Revenue code is required');
        const { postStayArticlePayment } = await import('@/lib/services/booking-folio.service');
        const payment = await postStayArticlePayment({
          reservationId: data.reservationId,
          revenueCodeId: data.revenueCodeId,
          amount: data.amount,
          paymentMethod: data.paymentMethod,
          registerRef: data.registerRef,
          bankReference: data.bankReference,
          bankTerminalId: data.bankTerminalId,
          explicit: data.folioType,
          reservationGuestId: data.reservationGuestId,
          allowCredit: data.allowCredit === true,
          createdByUserId: session?.sub,
          auditRequest: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        });
        return serialize(payment);
      }
      const payment = await postPayment({
        folioId: folioId!,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        registerRef: data.registerRef,
        bankReference: data.bankReference,
        bankTerminalId: data.bankTerminalId,
        revenueCodeId: data.revenueCodeId,
        allowCredit: data.allowCredit === true,
        createdByUserId: session?.sub,
        auditRequest: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
      });
      return serialize(payment);
    }
    assertPermission(session, PERMISSIONS.FOLIO_CHARGE);
    const data = chargeSchema.parse(body);
    return serialize(
        await postCharge({
          ...data,
          folioType: data.folioType,
          reservationGuestId: data.reservationGuestId,
          audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
        }),
      );
    });
  }
}
