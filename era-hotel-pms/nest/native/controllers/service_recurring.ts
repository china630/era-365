import { Controller, Get, HttpCode, HttpException, Post, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { z } from "zod";
import { runCronForEachTenant } from "@era/satellite-kit";
import { requireHotelModule } from "@/lib/hotel-module-gate";
import { fetchHotelPoolOrganizationIds } from "@/lib/cron-organization-ids";
import {
  createRecurringServiceSchedule,
  listRecurringServiceSchedules,
  runDueRecurringSchedules,
} from "@/lib/services/service-work-order.service";
import { nestHeader, runWithStaffTenantIfPresent } from "../../bridge";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";

const createSchema = z.object({
  title: z.string().min(1),
  category: z.string().optional(),
  cadence: z.enum(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "DATE", "EVENT"]),
  nextDueAt: z.string().datetime(),
  roomId: z.string().uuid().optional(),
  location: z.string().optional(),
  eventKey: z.string().optional(),
});

/**
 * Cron hook: generate work orders for due schedules (multi-org via orch pool registry).
 * Auth: Authorization Bearer SERVICE_CRON_SECRET, or legacy x-service-cron-secret = raw secret.
 * GET and POST stay on the staff session. PUT is the cron secret, not a staff cookie.
 */

@Controller()
export class ServiceRecurringController {
  @Get("api/service/recurring")
  @HttpCode(200)
  @UseGuards(HotelStaffGuard)
  async get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await requireHotelModule("hotel_service", session.organizationId);
      return listRecurringServiceSchedules();
    });
  }

  @Post("api/service/recurring")
  @HttpCode(201)
  @UseGuards(HotelStaffGuard)
  async post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await requireHotelModule("hotel_service", session.organizationId);
      const body = createSchema.parse(httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
      return createRecurringServiceSchedule({
        organizationId: session.organizationId,
        title: body.title,
        category: body.category,
        cadence: body.cadence,
        nextDueAt: new Date(body.nextDueAt),
        roomId: body.roomId,
        location: body.location,
        eventKey: body.eventKey,
      });
    });
  }

  @Put("api/service/recurring")
  @HttpCode(200)
  async put_2(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
      const legacy = nestHeader(httpReq, "x-service-cron-secret");
      const authorization = nestHeader(httpReq, "authorization") ?? (legacy ? `Bearer ${legacy}` : null);

      const gate = await runCronForEachTenant(
        {
          satelliteKey: "industry_hotel_pms",
          moduleKey: "hotel_service",
          authorization,
          cronSecretEnv: "SERVICE_CRON_SECRET",
          fetchPoolOrganizationIds: fetchHotelPoolOrganizationIds,
        },
        async (organizationId) => {
          const created = await runDueRecurringSchedules();
          return {
            organizationId,
            generated: created.length,
            ids: created.map((c) => c.id),
          };
        },
      );

      if (!gate.ok) {
        if (gate.status === 401) {
          throw new HttpException({ error: "Unauthorized" }, 401);
        }
        if (gate.status === 503) {
          throw new HttpException({ error: gate.reason }, 503);
        }
        return {
          generated: 0,
          skipped: true,
          reason: gate.reason,
          moduleKey: gate.moduleKey,
        };
      }

      return { byOrganization: gate.results };
    });
  }
}
