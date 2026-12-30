/** Cross-outlet transfer targets (ADR 25.2) — read-only foreign-outlet tables without switching session. */
import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  listTransferTargetOutlets,
  listTransferTargetTables,
} from "@/lib/services/ticket-outlet-transfer.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  requireOutletScopeForSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class OutletsTransferController {
  @Get("api/outlets/transfer-targets")
  @HttpCode(200)
  async targets(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.TICKETS_TRANSFER_OUTLETS,
          PERMISSIONS.TICKETS_MOVE,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const outletId = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (!outletId) return;
        const organizationId = requestOrganizationId();
        const outlets = await listTransferTargetOutlets(organizationId, outletId);
        return sendJson(httpRes, { outlets });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Get("api/outlets/:id/transfer-tables")
  @HttpCode(200)
  async tables(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.TICKETS_TRANSFER_OUTLETS,
          PERMISSIONS.TICKETS_MOVE,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const sessionOutletId = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (!sessionOutletId) return;
        const organizationId = requestOrganizationId();
        const targetOutletId = httpReq.params.id;
        const data = await listTransferTargetTables(
          organizationId,
          targetOutletId,
          sessionOutletId,
        );
        return sendJson(httpRes, data);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}