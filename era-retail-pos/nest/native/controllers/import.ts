/** Lifted from nest/generated/import.ts. Domain body unchanged. */
import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { listImportEntities } from "@/lib/import/adapters";
import {
  enterRetailStaff,
  retailNestSession,
  runWithRetailTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class ImportController {
  @Get("api/import")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterRetailStaff(httpReq, httpRes))) return;
    try {
      const session = await retailNestSession(httpReq);
      await runWithRetailTenant(session, async () => sendJson(httpRes, listImportEntities()));
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}