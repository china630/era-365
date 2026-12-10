import { Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { serialize } from "@/lib/serialize";
import {
  ensurePromoGroup,
  importPromoRoomingList,
  promoPostTour,
  releaseUnusedPromoRooms,
  upsertInfotourVariant,
} from "@/lib/services/infotour-promo.service";
import { parseRoomingCsv, parseRoomingSheet, type RoomingRow } from "@/lib/services/infotour-variant";
import { createReservation } from "@/lib/services/reservation.service";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  enterHotelStaff,
  hotelNestSession,
  runWithHotelTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const variantSchema = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(200),
  ratePlanId: z.string().nullable().optional(),
  maxNights: z.number().int().positive().max(60).nullable().optional(),
  includedProcedureCount: z.number().int().min(0).max(200).nullable().optional(),
  chargeMode: z.enum(["TARIFF", "COMPLIMENTARY"]),
  compReason: z.string().max(200).nullable().optional(),
  extrasPayer: z.enum(["STAY", "GUEST"]).optional(),
  autoReleaseHours: z.number().int().min(0).max(240).nullable().optional(),
  contentSourceCode: z.string().max(64).nullable().optional(),
});

const groupSchema = z.object({
  groupCode: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(200),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ratePlanCode: z.string().trim().min(1).max(64),
  lines: z
    .array(
      z.object({
        roomTypeId: z.string().min(1),
        quantity: z.number().int().positive().max(500),
        ratePlanId: z.string().nullable().optional(),
      }),
    )
    .min(1)
    .max(40),
});

const roomingSchema = z.object({
  groupCode: z.string().trim().min(1).max(64),
  variantCode: z.string().trim().min(1).max(64),
  checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  csvText: z.string().max(500_000).optional(),
  xlsxBase64: z.string().max(2_000_000).optional(),
  rows: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200),
        passport: z.string().max(40).nullable().optional(),
        phone: z.string().max(32).nullable().optional(),
        roomType: z.string().trim().min(1).max(40),
      }),
    )
    .max(200)
    .optional(),
});

const releaseSchema = z.object({
  allotmentBlockId: z.string().min(1),
  arrivalAt: z.string().datetime(),
  autoReleaseHours: z.number().int().min(0).max(240).nullable(),
  pickedByRoomType: z.record(z.string(), z.number().int().min(0)),
});

@Controller()
export class InfotourPromoController {
  @Post("api/infotour/variants")
  @HttpCode(200)
  async saveVariant(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterHotelStaff(httpReq, httpRes))) return;
    try {
      const session = await hotelNestSession(httpReq);
      await runWithHotelTenant(session, async () => {
        assertPermission(session, PERMISSIONS.INFOTOUR_PROMO);
        const body = variantSchema.parse(httpReq.body);
        const row = await upsertInfotourVariant(body);
        return sendJson(httpRes, serialize(row));
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/infotour/groups")
  @HttpCode(200)
  async saveGroup(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterHotelStaff(httpReq, httpRes))) return;
    try {
      const session = await hotelNestSession(httpReq);
      await runWithHotelTenant(session, async () => {
        assertPermission(session, PERMISSIONS.INFOTOUR_PROMO);
        const body = groupSchema.parse(httpReq.body);
        const row = await ensurePromoGroup(body);
        return sendJson(httpRes, row);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/infotour/rooming-list")
  @HttpCode(200)
  async rooming(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterHotelStaff(httpReq, httpRes))) return;
    try {
      const session = await hotelNestSession(httpReq);
      await runWithHotelTenant(session, async () => {
        assertPermission(session, PERMISSIONS.INFOTOUR_PROMO);
        const body = roomingSchema.parse(httpReq.body);
        const rows: RoomingRow[] = body.rows
          ? body.rows.map((row) => ({
              name: row.name,
              roomType: row.roomType,
              passport: row.passport ?? null,
              phone: row.phone ?? null,
            }))
          : body.xlsxBase64
            ? await parseRoomingSheet(Buffer.from(body.xlsxBase64, "base64"))
            : parseRoomingCsv(body.csvText ?? "");
        const result = await importPromoRoomingList({
          groupCode: body.groupCode,
          variantCode: body.variantCode,
          rows,
          checkInDate: new Date(`${body.checkInDate}T12:00:00+04:00`),
          checkOutDate: new Date(`${body.checkOutDate}T12:00:00+04:00`),
          createStay: async (stay) => {
            const org = requestOrganizationId();
            const guest = await prisma.guest.create({
              data: {
                organizationId: org,
                fullName: stay.row.name,
                phone: stay.row.phone,
              },
              select: { id: true },
            });
            const created = await createReservation({
              roomTypeId: stay.roomTypeId,
              guestId: guest.id,
              ratePlanId: stay.ratePlanId,
              checkInDate: stay.checkInDate,
              checkOutDate: stay.checkOutDate,
              groupId: stay.groupId,
              billingMode: stay.billingMode,
              adults: 1,
              paxGuests: [
                {
                  firstName: stay.row.name,
                  passportNo: stay.row.passport,
                  isPrimary: true,
                  ownsFolio: true,
                },
              ],
              audit: { userId: session.sub },
            });
            const reservationId = String((created as { id?: string }).id ?? "");
            return { reservationId, guestKey: guest.id };
          },
        });
        return sendJson(httpRes, result);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Get("api/infotour/post-tour")
  @HttpCode(200)
  async report(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterHotelStaff(httpReq, httpRes))) return;
    try {
      const session = await hotelNestSession(httpReq);
      await runWithHotelTenant(session, async () => {
        assertPermission(session, PERMISSIONS.INFOTOUR_PROMO);
        const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
        const groupCode = url.searchParams.get("groupCode")?.trim() ?? "";
        if (!groupCode) throw new Error("GROUP_CODE_REQUIRED");
        const report = await promoPostTour(groupCode);
        return sendJson(httpRes, report);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/infotour/auto-release")
  @HttpCode(200)
  async autoRelease(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterHotelStaff(httpReq, httpRes))) return;
    try {
      const session = await hotelNestSession(httpReq);
      await runWithHotelTenant(session, async () => {
        assertPermission(session, PERMISSIONS.INFOTOUR_PROMO);
        const body = releaseSchema.parse(httpReq.body);
        const result = await releaseUnusedPromoRooms({
          allotmentBlockId: body.allotmentBlockId,
          arrivalAt: new Date(body.arrivalAt),
          autoReleaseHours: body.autoReleaseHours,
          pickedByRoomType: body.pickedByRoomType,
        });
        return sendJson(httpRes, result);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
