import { Controller, Get, HttpCode, Param, Req, Res, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  getPatientBoardDetail,
  listOpenLabOrdersForPatient,
  listPatientBoardIndex,
} from "@/domain/lab/lab-patient-board.service";
import { bypassLabOrderHttpCache } from "@/lib/lab-order-http-cache";

@Controller()
export class LisPatientsRefBoardController {
  /** Patient index for MAIN lab board (LabRawResult + open orders). */
  @UseGuards(ClinicApiGuard)
  @Get("api/lis/patients/board")
  @HttpCode(200)
  async listBoard(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS);
      if (denied) return clinicBody(denied);
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const q = url.searchParams.get("q") ?? undefined;
      const date = url.searchParams.get("date") ?? undefined;
      const dateFrom = url.searchParams.get("dateFrom") ?? undefined;
      const dateTo = url.searchParams.get("dateTo") ?? undefined;
      const limit = Number(url.searchParams.get("limit") ?? "100");
      const includeOpen = url.searchParams.get("includeOpen") === "1";
      const items = await listPatientBoardIndex({
        organizationId: session.organizationId,
        q,
        date,
        dateFrom,
        dateTo,
        limit: Number.isFinite(limit) ? limit : 100,
        includeOpen,
      });
      return { items };
    });
  }

  /** Per-patient panel board with ordered analytes + latest raw values. */
  @UseGuards(ClinicApiGuard)
  @Get("api/lis/patients/:ref/open-orders")
  @HttpCode(200)
  async openOrders(@Req() httpReq: Request, @Param("ref") ref: string) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS);
      if (denied) return clinicBody(denied);
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const codesParam = url.searchParams.get("codes");
      const codes = codesParam
        ? codesParam
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean)
        : undefined;
      return listOpenLabOrdersForPatient({
        organizationId: session.organizationId,
        ref,
        codes,
      });
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/lis/patients/:ref/board")
  @HttpCode(200)
  async getBoard(
    @Req() httpReq: Request,
    @Param("ref") ref: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    bypassLabOrderHttpCache(httpReq, res);
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS);
      if (denied) return clinicBody(denied);
      return getPatientBoardDetail({
        organizationId: session.organizationId,
        ref,
      });
    });
  }
}
