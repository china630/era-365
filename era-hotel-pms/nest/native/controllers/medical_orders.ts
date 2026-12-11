import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { addLabResult, createOrder, postProcedureToFolio } from '@/lib/services/medical.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const orderSchema = z.object({
  reservationId: z.string().uuid(),
  orderType: z.string().min(1),
});

const labSchema = z.object({
  orderId: z.string().uuid(),
  testName: z.string(),
  resultValue: z.string(),
  flag: z.enum(['NORMAL', 'HIGH', 'LOW']).optional(),
});

const procSchema = z.object({
  reservationId: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  amount: z.number().positive(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MedicalOrdersController {
  @Post("api/medical/orders")
  @HttpCode(201)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.MEDICAL_MANAGE);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (body.orderId && body.testName) {
      return serialize(await addLabResult(body.orderId, labSchema.parse(body)));
    }
    if (body.code && body.name && body.amount) {
      return serialize(await postProcedureToFolio(body.reservationId, procSchema.parse(body)));
    }
    const data = orderSchema.parse(body);
    return serialize(await createOrder(data.reservationId, data.orderType));
    });
  }
}
