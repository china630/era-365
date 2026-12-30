/** Lifted from nest/generated/tables.ts. Domain body unchanged. */
import { Controller, Get, Post, Put, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import {
  createPosTable,
  findPosHallInOutlet,
  listOpenHeldTicketsWithTables,
  listPosTableCodesForOutlet,
  listPosTableLayoutsForHall,
  listPosTablesForFloor,
  outletPosTableCodesConflict,
  resolvePosTableCreateFields,
} from "@/lib/hall.service";
import { allocateGridPositions, POS_TABLE_DEFAULT_SIZE } from "@/lib/pos-table-code";
import { TABLE_DUPLICATE_CODE } from "@/lib/pos-table-errors";
import { describeTableRouteError } from "@/lib/pos-table-route-error";
import { attachDayNos } from "@/lib/ticket-helpers";
import { resolveOpsOutlet } from "@/lib/outlet-helpers";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { denyUnlessPermission, denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { TILL_READ_TABLES } from "@/lib/auth/read-permission-sets";
import { enterFnbStaff, nestOutletId, fnbNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithFnbTenant, runWithStaffTenantIfPresent, sendBytes, sendJson, sendRouteError, requireOutletScopeForSession } from "../../bridge";

const createSchema = z.object({
  outletCode: z.string().min(1).optional(),
  code: z.string().optional(),
  name: z.string().optional(),
  seats: z.number().int().positive().optional(),
  zone: z.string().nullable().optional(),
  hallId: z.string().nullable().optional(),
});


@Controller()
export class TablesController {
  @Get("api/tables")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      const web = await runWithFnbTenant(session, async () => {
              

  
    const denied = denyUnlessAnyPermission(session, TILL_READ_TABLES);
    if (denied) return sendJson(httpRes, denied.body, denied.status);
    const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
    if (session!.pin === true && !scoped) return;
    const selectedOutletId = scoped ?? undefined;
    const tables = await listPosTablesForFloor(selectedOutletId);
    const openTickets = await attachDayNos(await listOpenHeldTicketsWithTables(selectedOutletId));
    const openTicketIds = openTickets.map((row) => row.id);
    const precheckIds = new Set(
      openTicketIds.length === 0
        ? []
        : (
            await prisma.printJob.findMany({
              where: { type: "PRECHECK", ticketId: { in: openTicketIds } },
              select: { ticketId: true },
            })
          )
            .map((row) => row.ticketId)
            .filter((id): id is string => Boolean(id)),
    );
    const ticketByTable = new Map(
      openTickets
        .filter((row) => row.tableId)
        .map((row) => [row.tableId as string, row]),
    );
    const ticketById = new Map(openTickets.map((row) => [row.id, row]));
    return sendJson(httpRes, 
      tables.map((table) => {
        const ticket =
          (table.currentTicketId ? ticketById.get(table.currentTicketId) : undefined) ??
          ticketByTable.get(table.id);
        return {
          ...table,
          currentTicketId: table.currentTicketId ?? ticket?.id ?? null,
          status:
            table.status === "OCCUPIED" || table.currentTicketId || ticket
              ? table.status === "RESERVED" || table.status === "DIRTY"
                ? table.status
                : "OCCUPIED"
              : table.status,
          openTotalAzn: ticket ? Number(ticket.totalAzn) : null,
          openedAt: ticket ? ticket.openedAt.toISOString() : null,
          waiterLabel: ticket ? ticket.waiterLabel || ticket.openedByName : null,
          covers: ticket ? ticket.covers : null,
          ticketStatus: ticket?.status ?? null,
          dayNo: ticket?.dayNo ?? null,
          precheck: ticket ? precheckIds.has(ticket.id) : false,
        };
      }),
    );
  
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/tables")
  @HttpCode(200)
  async post_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      const web = await runWithFnbTenant(session, async () => {
              

  
    const denied = denyUnlessPermission(session, PERMISSIONS.TABLES_MANAGE);
    if (denied) return sendJson(httpRes, denied.body, denied.status);

    const body = createSchema.parse(httpReq.body);
    const organizationId = requestOrganizationId();
    const outlet = await resolveOpsOutlet(body.outletCode);
    const hallId = body.hallId ?? null;
    if (hallId) {
      const hall = await findPosHallInOutlet(hallId, outlet.id);
      if (!hall) return sendJson(httpRes, { error: "Hall not found" }, 404);
    }
    const { code, name } = await resolvePosTableCreateFields(outlet.id, {
      code: body.code,
      name: body.name,
    });
    const codeRows = await listPosTableCodesForOutlet(outlet.id);
    const outletCodes = codeRows.map((row) => row.code);
    if (outletPosTableCodesConflict(outletCodes, code)) {
      return sendJson(
        httpRes,
        { error: "Table code already exists", code: TABLE_DUPLICATE_CODE, tableCode: code },
        409,
      );
    }
    const layout = await listPosTableLayoutsForHall(outlet.id, hallId);
    const layoutBoxes = layout.map((row) => ({
      posX: row.posX,
      posY: row.posY,
      width: row.width ?? POS_TABLE_DEFAULT_SIZE.width,
      height: row.height ?? POS_TABLE_DEFAULT_SIZE.height,
    }));
    const [grid] = allocateGridPositions(layoutBoxes, 1);
    const table = await createPosTable({
      organizationId,
      outletId: outlet.id,
      code,
      name,
      seats: body.seats ?? 4,
      zone: body.zone ?? null,
      hallId,
      posX: grid?.posX ?? 0,
      posY: grid?.posY ?? 0,
    });
    return sendJson(httpRes, table, 201);
  
      });
    } catch (err) {
      const tableErr = describeTableRouteError(err);
      if (tableErr) return sendJson(httpRes, tableErr.body, tableErr.status);
      await sendRouteError(httpRes, err);
    }
  }
}
