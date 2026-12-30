import { Controller, Get, HttpCode, Param, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { requestOrganizationId } from "@/lib/request-organization";
import { resolveSessionStaffRosterId } from "@/lib/staff-roster-session";
import {
  isManagerOperationType,
  permissionForManagerOperation,
  type ManagerOperationType,
} from "@/lib/manager-operation-types";
import {
  createManagerRequest,
  decideManagerRequest,
  getManagerRequest,
  listManagerRequests,
  ManagerRequestServiceError,
  withdrawManagerRequest,
  countPendingManagerRequestsForOutlet,
} from "@/lib/services/manager-request.service";
import { ManagerRequestGuardError } from "@/lib/services/manager-request-guards.service";
import {
  staffCanDecideManagerOperation,
  staffHasManagerQueueDeciderRole,
} from "@/lib/manager-queue-session";
import { isManagerPinError, sendManagerPinJson } from "@/lib/manager-pin-http";
import {
  denyPinOutletAccess,
  denyPinSessionCurrentOutlet,
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  requireOutletScopeForSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const createSchema = z.object({
  ticketId: z.string().min(1),
  operationType: z.string().min(1),
  params: z.record(z.unknown()),
  reason: z.string().max(500).optional(),
  idempotencyKey: z.string().max(128).optional(),
});

const decideSchema = z.object({
  approve: z.boolean(),
  comment: z.string().max(200).optional(),
  managerConfirmation: z
    .object({
      login: z.string().min(1).max(80),
      pin: z.string().min(4).max(8),
    })
    .optional(),
});

function isCrossOutletTransferOp(operationType: string): boolean {
  return operationType.startsWith("TRANSFER_OUTLET_");
}

function managerCanDecide(
  permissions: string[],
  operationType: ManagerOperationType,
): boolean {
  const required = permissionForManagerOperation(operationType);
  return permissions.includes(required);
}

@Controller()
export class ManagerRequestsController {
  @Get("api/manager-requests/pending-count")
  @HttpCode(200)
  async pendingCount(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const organizationId = requestOrganizationId();
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq);
        if (!outletId) return sendJson(httpRes, { count: 0 });
        if (await denyPinOutletAccess(session, outletId, httpRes, sendJson)) return;
        if (denyPinSessionCurrentOutlet(session, outletId, httpRes, sendJson)) return;
        const authorStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        const managerView = staffHasManagerQueueDeciderRole(session);
        if (managerView) {
          const pending = await listManagerRequests({
            organizationId,
            outletId,
            tab: "pending",
            managerView: true,
            authorStaffRosterId,
          });
          const count = pending.filter((row) =>
            staffCanDecideManagerOperation(session, row.operationType as ManagerOperationType),
          ).length;
          return sendJson(httpRes, { count });
        }
        const count = await countPendingManagerRequestsForOutlet(organizationId, outletId, {
          managerView: false,
          authorStaffRosterId,
        });
        return sendJson(httpRes, { count });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Get("api/manager-requests")
  @HttpCode(200)
  async list(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const organizationId = requestOrganizationId();
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq);
        if (outletId && (await denyPinOutletAccess(session, outletId, httpRes, sendJson))) return;
        const tab = String(httpReq.query.tab ?? "pending");
        const tabNorm =
          tab === "approved" || tab === "rejected" || tab === "closed" ? tab : "pending";
        const authorStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        const managerView = staffHasManagerQueueDeciderRole(session);
        let rows = await listManagerRequests({
          organizationId,
          outletId: outletId ?? null,
          tab: tabNorm,
          authorStaffRosterId,
          managerView,
          operationType: typeof httpReq.query.operationType === "string" ? httpReq.query.operationType : null,
          waiterStaffRosterId:
            typeof httpReq.query.waiterId === "string" ? httpReq.query.waiterId : null,
        });
        if (managerView) {
          rows = rows.filter((row) =>
            staffCanDecideManagerOperation(session, row.operationType as ManagerOperationType),
          );
        }
        return sendJson(httpRes, { requests: rows });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Get("api/manager-requests/:id")
  @HttpCode(200)
  async getOne(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const organizationId = requestOrganizationId();
        const row = await getManagerRequest(organizationId, httpReq.params.id);
        if (!row) return sendJson(httpRes, { error: "Not found" }, 404);
        if (await denyPinOutletAccess(session, row.sourceOutletId, httpRes, sendJson)) return;
        if (denyPinSessionCurrentOutlet(session, row.sourceOutletId, httpRes, sendJson)) return;
        const authorStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        const managerView = staffHasManagerQueueDeciderRole(session);
        const canSee =
          managerView && staffCanDecideManagerOperation(session, row.operationType as ManagerOperationType);
        if (!canSee && row.authorStaffRosterId !== authorStaffRosterId) {
          return sendJson(httpRes, { error: "Not found" }, 404);
        }
        return sendJson(httpRes, { request: row });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/manager-requests")
  @HttpCode(200)
  async create(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const body = createSchema.parse(httpReq.body ?? {});
        if (!isManagerOperationType(body.operationType)) {
          return sendJson(httpRes, { error: "Invalid operation type" }, 400);
        }
        const organizationId = requestOrganizationId();
        const authorStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        if (!authorStaffRosterId) return sendJson(httpRes, { error: "Staff required" }, 403);
        const ticket = await import("@/lib/ticket.service").then((m) => m.findTicketById(body.ticketId));
        if (!ticket || ticket.organizationId !== organizationId) {
          return sendJson(httpRes, { error: "Ticket not found" }, 404);
        }
        if (await denyPinOutletAccess(session, ticket.outletId, httpRes, sendJson)) return;
        if (denyPinSessionCurrentOutlet(session, ticket.outletId, httpRes, sendJson)) return;
        try {
          const created = await createManagerRequest({
            organizationId,
            authorStaffRosterId,
            ticketId: body.ticketId,
            operationType: body.operationType,
            paramsJson: body.params,
            reason: body.reason,
            idempotencyKey: body.idempotencyKey,
          });
          return sendJson(httpRes, created);
        } catch (err) {
          if (err instanceof ManagerRequestServiceError || err instanceof ManagerRequestGuardError) {
            return sendJson(httpRes, { code: err.code }, err.httpStatus);
          }
          throw err;
        }
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/manager-requests/:id/withdraw")
  @HttpCode(200)
  async withdraw(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const organizationId = requestOrganizationId();
        const authorStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        if (!authorStaffRosterId) return sendJson(httpRes, { error: "Forbidden" }, 403);
        const existingWithdraw = await getManagerRequest(organizationId, httpReq.params.id);
        if (!existingWithdraw) return sendJson(httpRes, { error: "Not found" }, 404);
        if (await denyPinOutletAccess(session, existingWithdraw.sourceOutletId, httpRes, sendJson)) return;
        if (denyPinSessionCurrentOutlet(session, existingWithdraw.sourceOutletId, httpRes, sendJson)) {
          return;
        }
        try {
          await withdrawManagerRequest({
            organizationId,
            requestId: httpReq.params.id,
            authorStaffRosterId,
          });
          return sendJson(httpRes, { ok: true });
        } catch (err) {
          if (err instanceof ManagerRequestServiceError) {
            return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
          }
          throw err;
        }
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/manager-requests/:id/decide")
  @HttpCode(200)
  async decide(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const body = decideSchema.parse(httpReq.body ?? {});
        const organizationId = requestOrganizationId();
        const deciderStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        if (!deciderStaffRosterId) return sendJson(httpRes, { error: "Forbidden" }, 403);
        const existing = await getManagerRequest(organizationId, httpReq.params.id);
        if (!existing) return sendJson(httpRes, { error: "Not found" }, 404);
        const sessionOutlet =
          session?.outletId?.trim() ?? nestOutletId(httpReq) ?? "";
        const outletAllowed =
          existing.sourceOutletId === sessionOutlet ||
          (isCrossOutletTransferOp(existing.operationType) &&
            existing.targetOutletId === sessionOutlet);
        if (!outletAllowed) {
          if (denyPinSessionCurrentOutlet(session, existing.sourceOutletId, httpRes, sendJson)) {
            return;
          }
        }
        if (
          await denyPinOutletAccess(
            session,
            outletAllowed ? sessionOutlet : existing.sourceOutletId,
            httpRes,
            sendJson,
          )
        ) {
          return;
        }
        if (!isManagerOperationType(existing.operationType)) {
          return sendJson(httpRes, { error: "Invalid operation" }, 400);
        }
        const perms = session?.permissions ?? [];
        if (!managerCanDecide(perms, existing.operationType)) {
          return sendJson(httpRes, { error: "Forbidden" }, 403);
        }
        const staffRow = await import("@/lib/prisma").then((m) =>
          m.prisma.staffRoster.findFirst({
            where: { id: deciderStaffRosterId, organizationId },
            select: { staffCode: true },
          }),
        );
        try {
          const result = await decideManagerRequest({
            organizationId,
            requestId: httpReq.params.id,
            deciderStaffRosterId,
            deciderStaffCode: staffRow?.staffCode ?? deciderStaffRosterId,
            approve: body.approve,
            comment: body.comment,
            managerConfirmation: body.managerConfirmation,
            auditUserId: session?.sub,
          });
          return sendJson(httpRes, result);
        } catch (err) {
          if (isManagerPinError(err)) {
            return sendManagerPinJson(httpRes, sendJson, err, {
              userId: session?.sub,
              ticketId: existing.ticketId,
              operation: existing.operationType,
            });
          }
          if (err instanceof ManagerRequestServiceError) {
            return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
          }
          throw err;
        }
      });
    } catch (err) {
      if (isManagerPinError(err)) {
        return sendManagerPinJson(httpRes, sendJson, err);
      }
      await sendRouteError(httpRes, err);
    }
  }
}