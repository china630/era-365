import { Controller, HttpCode, HttpException, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { createServiceRequest, findRoomIdByNumber } from "@/lib/services/service-work-order.service";
import { runWithStaffTenantIfPresent } from "../../bridge";

const bodySchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  roomNumber: z.string().max(16).optional(),
  token: z.string().optional(),
});

/** Public guest service request (QR in room). Optional SERVICE_GUEST_TOKEN env. */

@Controller()
export class ServiceGuestRequestController {
  @Post("api/service/guest-request")
  @HttpCode(201)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
      const expected = process.env.SERVICE_GUEST_TOKEN?.trim();
      const body = bodySchema.parse(httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
      if (expected && body.token !== expected) {
        throw new HttpException({ error: "Invalid token" }, 401);
      }

      const roomId = body.roomNumber ? await findRoomIdByNumber(body.roomNumber) : undefined;

      const row = await createServiceRequest({
        title: body.title,
        description: body.description,
        source: "GUEST",
        roomId,
        location: body.roomNumber ? `Room ${body.roomNumber}` : undefined,
        reportedBy: "guest-portal",
        category: "guest_request",
        priority: "NORMAL",
      });
      return { ok: true, id: row.id };
    });
  }
}
