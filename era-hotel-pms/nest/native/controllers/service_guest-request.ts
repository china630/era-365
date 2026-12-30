import { Controller, HttpCode, HttpException, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { runInSatelliteTenant, satelliteRuntimeConfig, resolveSatelliteOrganizationId } from "@era/satellite-kit";
import { createServiceRequest, findRoomIdByNumber } from "@/lib/services/service-work-order.service";
import { resolveUniqueRoomAcrossPool } from "@/lib/pool-tenant-resolve";
import { withHotelPublicHttp } from "../../bridge";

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
    return withHotelPublicHttp(httpReq, async () => {
      const expected = process.env.SERVICE_GUEST_TOKEN?.trim();
      const body = bodySchema.parse(httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
      if (expected && body.token !== expected) {
        throw new HttpException({ error: "Invalid token" }, 401);
      }

      if (!body.roomNumber?.trim()) {
        throw new HttpException(
          { error: "roomNumber required to resolve hotel organization on SHARED pool" },
          400,
        );
      }

      if (satelliteRuntimeConfig().deploymentTopology === "SHARED") {
        const roomHit = await resolveUniqueRoomAcrossPool(body.roomNumber);
        if (!roomHit) {
          throw new HttpException({ error: "Room not found" }, 404);
        }
        const row = await runInSatelliteTenant(roomHit.organizationId, async () => {
          return createServiceRequest({
            title: body.title,
            description: body.description,
            source: "GUEST",
            roomId: roomHit.roomId,
            location: `Room ${body.roomNumber}`,
            reportedBy: "guest-portal",
            category: "guest_request",
            priority: "NORMAL",
          });
        });
        return { ok: true, id: row.id };
      }

      const organizationId = resolveSatelliteOrganizationId({ allowFallback: true }).organizationId;
      const row = await runInSatelliteTenant(organizationId, async () => {
        const roomId = await findRoomIdByNumber(body.roomNumber!.trim());
        if (!roomId) {
          throw new HttpException({ error: "Room not found" }, 404);
        }
        return createServiceRequest({
          title: body.title,
          description: body.description,
          source: "GUEST",
          roomId,
          location: `Room ${body.roomNumber}`,
          reportedBy: "guest-portal",
          category: "guest_request",
          priority: "NORMAL",
        });
      });
      return { ok: true, id: row.id };
    });
  }
}