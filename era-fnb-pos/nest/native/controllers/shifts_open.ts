/** Lifted from nest/generated/shifts_open.ts. Domain body unchanged. */
import { Controller, Get, Post, Put, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { resolveOpsOutlet } from "@/lib/outlet-helpers";
import { closedTicketsForShiftDrawer, countOpenHeldTickets, findOpenPosShiftForOutlet, reportFnbPosStationCapacityFireAndForget } from "@/lib/shift.service";
import { manualOpenPosShiftForOutlet } from "@/lib/open-shift";
import { reportPosShiftStatus } from "@/lib/pms-bridge-client";
import { sessionActorName } from "@/lib/session";
import { denyUnlessPermission } from "@/lib/auth/require";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { isShiftStale } from "@/lib/business-day";
import { cashDrawerForShift } from "@/lib/cash-drawer";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  nestOutletId,
  nestQuery,
  readNestForm,
  rejectMissingAgency,
  runWithFnbTenant,
  runWithStaffTenantIfPresent,
  sendBytes,
  sendJson,
  sendRouteError,
  denyPinOutletAccess,
} from "../../bridge";

const openSchema = z.object({
  outletCode: z.string().min(1).optional(),
  openingCash: z.number().nonnegative().default(0),
  fiscalDeviceId: z.string().min(1).max(64).optional(),
  bankTerminalId: z.string().min(1).max(64).optional(),
});


@Controller()
export class ShiftsOpenController {
  @Get("api/shifts/open")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      const web = await runWithFnbTenant(session, async () => {
              

  
    const denied = denyUnlessPermission(session, PERMISSIONS.SHIFTS_OPEN);
    if (denied) return sendJson(httpRes, denied.body, denied.status);
    const outletId = session?.outletId?.trim() || nestOutletId(httpReq);
    const shift = outletId ? await findOpenPosShiftForOutlet(outletId) : null;
    const profile = await getFnbOrgProfile();
    const mayClose = session
      ? sessionHasFnbPermission(session, PERMISSIONS.SHIFTS_CLOSE)
      : false;
    const mayPay = session
      ? sessionHasFnbPermission(session, PERMISSIONS.TICKETS_PAY)
      : false;
    const mayDiscount = session
      ? sessionHasFnbPermission(session, PERMISSIONS.TICKETS_DISCOUNT)
      : false;
    const maySales = session
      ? sessionHasFnbPermission(session, PERMISSIONS.SCREEN_SALES)
      : false;
    if (shift && (await denyPinOutletAccess(session, shift.outletId, httpRes, sendJson))) {
      return;
    }
    if (!shift) {
      return sendJson(httpRes, {
        status: "NONE",
        stale: false,
        businessDayStart: profile.businessDayStart,
        mayClose,
        mayPay,
        mayDiscount,
        maySales,
      });
    }
    const closed = await closedTicketsForShiftDrawer(
      shift.outletId,
      shift.openedAt,
      new Date(),
    );
    const till = { cash: 0, card: 0, transfer: 0, openChecks: 0 };
    for (const row of closed) {
      const amount = Number(row.totalAzn);
      const method = (row.paymentMethod ?? "").toUpperCase();
      if (method === "CASH") till.cash += amount;
      else if (method === "CARD") till.card += amount;
      else if (method === "TRANSFER") till.transfer += amount;
    }
    till.cash = Math.round(till.cash * 100) / 100;
    till.card = Math.round(till.card * 100) / 100;
    till.transfer = Math.round(till.transfer * 100) / 100;
    till.openChecks = await countOpenHeldTickets(shift.outletId);
    const { shiftCanRaiseAutoOpeningCash } = await import("@/lib/open-shift");
    const canRaiseAutoOpeningCash = await shiftCanRaiseAutoOpeningCash(shift.id, shift.outletId);
    return sendJson(httpRes, {
      ...shift,
      stale: isShiftStale(shift.openedAt, new Date(), profile.businessDayStart),
      businessDayStart: profile.businessDayStart,
      drawer: await cashDrawerForShift(shift),
      till,
      mayClose,
      mayPay,
      mayDiscount,
      maySales,
      canRaiseAutoOpeningCash,
    });
  
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/shifts/open")
  @HttpCode(200)
  async post_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      const web = await runWithFnbTenant(session, async () => {
              

  
    const denied = denyUnlessPermission(session, PERMISSIONS.SHIFTS_OPEN);
    if (denied) return sendJson(httpRes, denied.body, denied.status);
    const body = openSchema.parse(httpReq.body);

    const outlet = await resolveOpsOutlet(body.outletCode);
    const { outletAllowsTill } = await import("@/lib/outlet-capabilities");
    if (!outletAllowsTill(outlet)) {
      return sendJson(httpRes, 
        {
          error: "Outlet has no till capability — cannot open POS shift",
          code: "OUTLET_NO_TILL",
        }, 400);
    }

    const { resolveDefaultDevicesForSatellite } = await import("@era/satellite-kit");
    const { requestOrganizationId } = await import("@/lib/request-organization");
    const organizationId = requestOrganizationId();
    const defaults = resolveDefaultDevicesForSatellite({
      organizationId,
      outletCode: outlet.code,
    });
    const fiscalDeviceId =
      body.fiscalDeviceId ?? defaults.fiscalDeviceId ?? undefined;
    const bankTerminalId =
      body.bankTerminalId ?? defaults.bankTerminalId ?? undefined;

    {
      const { assertLiveFiscalReady, resolveOperatingMode } = await import("@era/satellite-kit");
      const { eraFiscalLiveEnabled } = await import("@/lib/fiscal-live");
      const { fiscalizeOnParent } = await import("@/lib/fiscal-route");
      const mode = await resolveOperatingMode(organizationId);
      const parentFiscalRoute = fiscalizeOnParent(mode);
      // Live rubik lives in the fiscal kit (not F&B .env). Via-hotel / PARENT: no local KKM.
      if (!parentFiscalRoute && eraFiscalLiveEnabled()) {
        assertLiveFiscalReady({ organizationId, outletCode: outlet.code });
        if (!fiscalDeviceId) {
          return sendJson(httpRes,
            {
              error: "Select a fiscal cash register (KKM) before opening the shift",
              code: "DEVICE_SELECTION_REQUIRED",
            }, 400);
        }
      }
    }

    const { shift, created } = await manualOpenPosShiftForOutlet({
      outletId: outlet.id,
      organizationId,
      outletCode: outlet.code,
      openingCash: body.openingCash,
      openedBy: sessionActorName(session),
      fiscalDeviceId: fiscalDeviceId ?? null,
      bankTerminalId: bankTerminalId ?? null,
    });

    if (!created) {
      const { applyOpeningCashToAutoShift } = await import("@/lib/open-shift");
      const raised = await applyOpeningCashToAutoShift({
        shiftId: shift.id,
        outletId: outlet.id,
        organizationId,
        openingCash: body.openingCash,
        actorId: session?.sub ?? null,
      });
      const outShift = raised.updated && raised.shift ? raised.shift : shift;
      return sendJson(httpRes, outShift);
    }

    await reportPosShiftStatus(
      {
        outletCode: outlet.code,
        status: "OPEN",
        shiftId: shift.id,
      },
      organizationId,
    );

    await recordFbAudit(
      { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
      "PosShift",
      shift.id,
      "OPEN",
      {
        outletId: outlet.id,
        outletCode: outlet.code,
        openingCash: body.openingCash,
        fiscalDeviceId: fiscalDeviceId ?? null,
        bankTerminalId: bankTerminalId ?? null,
      },
    );

    const { syncFnbChannelPrices } = await import("@/lib/channel-price-sync");
    void syncFnbChannelPrices(organizationId).catch(() => undefined);

    reportFnbPosStationCapacityFireAndForget();

    return sendJson(httpRes, shift, created ? 201 : 200);
  
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
