import { Controller, Get, HttpCode, Req } from "@nestjs/common";
import type { Request } from "express";
import {
  withClinicPublicHttp,
  runWithClinicTenant,
  clinicRoute,
  clinicBody,
} from "../../bridge";
import { listImportEntities } from "@/lib/import/adapters";
import { assertClinicImportAccess } from "@/lib/import/auth";

@Controller()
export class ImportController {
  @Get("api/import")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withClinicPublicHttp(httpReq, async () => {
      const access = await assertClinicImportAccess(clinicRoute(httpReq));
      if (access.error) return clinicBody(access.error);
      return runWithClinicTenant(access.session, async () => await listImportEntities());
    });
  }
}