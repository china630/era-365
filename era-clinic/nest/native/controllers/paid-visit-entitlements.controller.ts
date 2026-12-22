import { Controller, Get, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import { withClinicStaff, clinicBody } from "../../bridge";
import { z } from "zod";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  listPaidVisitBadgesForPatients,
  lookupPaidVisitWindow,
} from "@/domain/visit/paid-visit-entitlement.service";
import {
  createPaidDoctorVisit,
  listPaidVisitCatalog,
  listPaidVisitDoctors,
  searchPaidVisitPatients,
  PaidDoctorVisitError,
} from "@/domain/visit/paid-doctor-visit.service";

const createSchema = z.object({
  patientRefId: z.string().min(1).optional(),
  newPatient: z
    .object({
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      sex: z.enum(["MALE", "FEMALE", "UNKNOWN"]).optional(),
      phone: z.string().optional(),
      finCode: z.string().optional(),
      passportNumber: z.string().optional(),
      issuingCountry: z.string().optional(),
    })
    .optional(),
  practitionerId: z.string().min(1),
  serviceCode: z.string().min(1),
  visitContext: z.enum(["STANDALONE", "WITH_TREATMENT", "ADDITIONAL_IN_COURSE"]).optional(),
  scheduledAt: z.string().optional().nullable(),
  forceNewPaid: z.boolean().optional(),
});

@Controller()
export class PaidVisitEntitlementsController {
  @UseGuards(ClinicApiGuard)
  @Get("api/paid-visit-entitlements")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_VISITS);
      if (denied) return clinicBody(denied);
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const patientRefId = (url.searchParams.get("patientRefId") ?? "").trim();
      const practitionerId = (url.searchParams.get("practitionerId") ?? "").trim();
      const patientRefIds = (url.searchParams.get("patientRefIds") ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
      if (patientRefIds.length) {
        const badges = await listPaidVisitBadgesForPatients(patientRefIds);
        return { badges: Object.fromEntries(badges) };
      }
      const q = (url.searchParams.get("q") ?? "").trim();
      if (q) {
        return { items: await searchPaidVisitPatients(q) };
      }
      if (url.searchParams.get("catalog") === "1") {
        const [items, doctors] = await Promise.all([
          listPaidVisitCatalog(),
          listPaidVisitDoctors(),
        ]);
        return { items, doctors };
      }
      if (!patientRefId || !practitionerId) {
        throw new HttpException({ error: "patientRefId and practitionerId required" }, 400);
      }
      return lookupPaidVisitWindow({ patientRefId, practitionerId });
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/paid-doctor-visits")
  @HttpCode(200)
  async post_1(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_VISITS);
      if (denied) return clinicBody(denied);
      try {
        const body = createSchema.parse(httpReq.body);
        const result = await createPaidDoctorVisit(body);
        throw new HttpException(result, 201);
      } catch (err) {
        if (err instanceof HttpException) throw err;
        if (err instanceof PaidDoctorVisitError) {
          throw new HttpException({ error: err.message, code: err.code }, err.status);
        }
        throw err;
      }
    });
  }
}
