/** PrintJob queue list / retry / mark (Stage1 F9 — browser print, not ESC/POS). */
import { Controller, Get, Post, Patch, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  copyPrintJob,
  listPrintJobsForSession,
  redirectPrintJob,
} from "@/lib/print-job-queue.service";
import { requeuePrintJobForRelay } from "@/lib/print-job-relay.service";
import { resolveSessionStaffRosterId } from "@/lib/staff-roster-session";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  printQueueStatusForSession,
  waiterStaffRosterIdFromSession,
} from "@/lib/print-queue-status.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
  requireOutletScopeForSession,
  denyPinTicketOutlet,
  denyPinOutletAccess,
} from "../../bridge";

@Controller()
export class PrintJobsController {
  @Get("api/print-jobs")
  @HttpCode(200)
  async list(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
          PERMISSIONS.TICKETS_LINES,
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const status = typeof httpReq.query?.status === "string" ? httpReq.query.status : undefined;
        const type = typeof httpReq.query?.type === "string" ? httpReq.query.type : undefined;
        const printerId =
          typeof httpReq.query?.printerId === "string" ? httpReq.query.printerId : undefined;
        const unprintedOnly = httpReq.query?.unprinted === "1" || httpReq.query?.tab === "unprinted";
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq) ?? null;
        const waiterStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        let jobs = await listPrintJobsForSession({
          organizationId,
          outletId,
          session,
          waiterStaffRosterId,
          status: status as "QUEUED" | "PRINTED" | "FAILED" | "PRINTING" | undefined,
          type,
          unprintedOnly,
        });
        if (printerId) {
          jobs = jobs.filter(
            (j) => j.fnbPrinterId === printerId || j.printerId === printerId,
          );
        }
        return sendJson(httpRes, { jobs });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/print-jobs/:id")
  @HttpCode(200)
  async patch(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = z
          .object({ status: z.enum(["QUEUED", "PRINTED", "FAILED"]) })
          .parse(httpReq.body ?? {});
        const organizationId = requestOrganizationId();
        const existing = await prisma.printJob.findFirst({
          where: { id: httpReq.params.id, organizationId },
          include: { ticket: true },
        });
        if (!existing) return sendJson(httpRes, { error: "Not found" }, 404);
        if (await denyPinTicketOutlet(session, existing.ticket, httpRes, sendJson)) return;
        const job = await prisma.printJob.update({
          where: { id: existing.id },
          data: { status: body.status },
        });
        return sendJson(httpRes, { job });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/print-jobs/:id/retry")
  @HttpCode(200)
  async retry(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq) ?? null;
        const existing = await prisma.printJob.findFirst({
          where: { id: httpReq.params.id, organizationId },
          include: { ticket: true },
        });
        if (!existing) return sendJson(httpRes, { error: "Not found" }, 404);
        if (await denyPinTicketOutlet(session, existing.ticket, httpRes, sendJson)) return;
        const allowed = await listPrintJobsForSession({
          organizationId,
          outletId,
          session,
          unprintedOnly: false,
        });
        if (!allowed.some((j) => j.id === existing.id)) {
          return sendJson(httpRes, { error: "Forbidden" }, 403);
        }
        if (existing.status === "QUEUED" && existing.relayStatus === "PENDING") {
          return sendJson(httpRes, { job: existing });
        }
        const retried = await requeuePrintJobForRelay(organizationId, existing.id);
        if (!retried || "error" in retried) {
          return sendJson(httpRes, { error: retried?.error ?? "Retry failed" }, 400);
        }
        return sendJson(httpRes, { job: retried.job });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/print-jobs/:id/copy")
  @HttpCode(200)
  async copy(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq) ?? null;
        const existing = await prisma.printJob.findFirst({
          where: { id: httpReq.params.id, organizationId },
          include: { ticket: true },
        });
        if (!existing) return sendJson(httpRes, { error: "Not found" }, 404);
        if (await denyPinTicketOutlet(session, existing.ticket, httpRes, sendJson)) return;
        const allowed = await listPrintJobsForSession({
          organizationId,
          outletId,
          session,
          unprintedOnly: false,
        });
        if (!allowed.some((j) => j.id === existing.id)) {
          return sendJson(httpRes, { error: "Forbidden" }, 403);
        }
        const job = await copyPrintJob(organizationId, httpReq.params.id);
        if (!job) return sendJson(httpRes, { error: "Not found" }, 404);
        await recordFbAudit({ userId: session?.sub }, "PrintJob", job.id, "PRINT_COPY", {
          sourceJobId: httpReq.params.id,
        });
        return sendJson(httpRes, { job });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/print-jobs/:id/redirect")
  @HttpCode(200)
  async redirect(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [PERMISSIONS.SCREEN_SALES]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const body = z.object({ fnbPrinterId: z.string().min(1) }).parse(httpReq.body ?? {});
        const organizationId = requestOrganizationId();
        const existing = await prisma.printJob.findFirst({
          where: { id: httpReq.params.id, organizationId },
          include: { ticket: true },
        });
        if (!existing) return sendJson(httpRes, { error: "Not found" }, 404);
        if (await denyPinTicketOutlet(session, existing.ticket, httpRes, sendJson)) return;
        const printerRow = await prisma.fnbPrinter.findFirst({
          where: { id: body.fnbPrinterId, organizationId },
        });
        if (!printerRow) return sendJson(httpRes, { error: "Printer not found" }, 404);
        if (
          session?.pin === true &&
          printerRow.outletId &&
          (await denyPinOutletAccess(session, printerRow.outletId, httpRes, sendJson))
        ) {
          return;
        }
        const jobOutletId = existing.ticket?.outletId ?? null;
        const result = await redirectPrintJob(
          organizationId,
          httpReq.params.id,
          body.fnbPrinterId,
          jobOutletId,
        );
        if ("error" in result) {
          if (result.error === "NOT_FOUND") return sendJson(httpRes, { error: "Not found" }, 404);
          if (result.error === "OUTLET_MISMATCH") {
            return sendJson(httpRes, { error: "Forbidden" }, 403);
          }
          return sendJson(httpRes, { error: "Printer not found" }, 404);
        }
        await recordFbAudit(
          { userId: session?.sub },
          "PrintJob",
          result.job.id,
          "PRINT_REDIRECT",
          { fnbPrinterId: body.fnbPrinterId },
        );
        return sendJson(httpRes, { job: result.job });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Get("api/print-jobs/status")
  @HttpCode(200)
  async status(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
          PERMISSIONS.TICKETS_LINES,
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const organizationId = requestOrganizationId();
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq) ?? null;
        if (!outletId) return sendJson(httpRes, { error: "Outlet is required" }, 400);
        if (session?.pin === true && (await denyPinOutletAccess(session, outletId, httpRes, sendJson))) {
          return;
        }
        const rosterId =
          (await resolveSessionStaffRosterId(organizationId, session!)) ??
          (await waiterStaffRosterIdFromSession(session));
        const statusPayload = await printQueueStatusForSession({
          organizationId,
          outletId,
          session,
          waiterStaffRosterId: rosterId,
        });
        return sendJson(httpRes, statusPayload);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Get("api/print-jobs/outlet-printers")
  @HttpCode(200)
  async outletPrinters(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const organizationId = requestOrganizationId();
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq) ?? null;
        if (session?.pin === true && (await denyPinOutletAccess(session, outletId, httpRes, sendJson))) {
          return;
        }
        const printers = await prisma.fnbPrinter.findMany({
          where: {
            organizationId,
            ...(outletId ? { outletId } : {}),
          },
          orderBy: { name: "asc" },
        });
        return sendJson(httpRes, {
          printers: printers.map((p) => ({ id: p.id, name: p.name, kind: p.kind })),
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
