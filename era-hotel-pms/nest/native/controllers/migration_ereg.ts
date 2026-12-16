import { Controller, Get, HttpCode, HttpException, Post, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { z } from "zod";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from "@/lib/serialize";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requireHotelModule } from "@/lib/hotel-module-gate";
import { EregPortalError } from "@/lib/migration/ereg-protocol";
import { DEFAULT_EREG_DRAFT } from "@/lib/migration/ereg-payload";
import {
  changeEregApplication,
  confirmEregNotification,
  eregAddresses,
  eregCaptcha,
  eregRefreshCatalogs,
  eregRequestTwoFactor,
  eregResendTwoFactor,
  eregSessionView,
  eregSignIn,
  eregSyncStatuses,
  deferEregUntilWindow,
  editEregApplication,
  getEregDraft,
  getMigrationSettingsView,
  listEregHistory,
  listEregQueue,
  pollEregPortal,
  loadEregNotification,
  quietPortalResult,
  readServiceWindow,
  saveEregDraft,
  saveMigrationSettingsView,
  searchEregByDocument,
  sendEregApplication,
  sendQueuedApplications,
} from "@/lib/migration/ereg-portal.service";

const dayWindowSchema = z.object({
  enabled: z.boolean(),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
});

const settingsSchema = z.object({
  username: z.string().max(200),
  password: z.string().max(200).optional(),
  portalAddressId: z.string().max(80).optional().default(""),
  portalAddressLabel: z.string().max(300).optional().default(""),
  stayPeriodDays: z.coerce.number().int().min(1).max(365).optional().default(90),
  arrivalReasonCode: z.string().max(20).optional().default("9"),
  applicantPersonCode: z.string().max(20).optional().default("2"),
  notificationLanguage: z.enum(["1", "2", "3"]).optional().default("1"),
  serviceHours: z
    .object({
      checkEnabled: z.boolean(),
      timeZone: z.string().min(1).max(64),
      days: z.object({
        mon: dayWindowSchema,
        tue: dayWindowSchema,
        wed: dayWindowSchema,
        thu: dayWindowSchema,
        fri: dayWindowSchema,
        sat: dayWindowSchema,
        sun: dayWindowSchema,
      }),
    })
      .optional(),
  pollIntervalMinutes: z.coerce.number().int().min(5).max(240).optional(),
  registrationDeadlineDays: z.coerce.number().int().min(1).max(90).optional(),
  registrationDeadlineKind: z.enum(["CALENDAR", "WORKING"]).optional(),
  portalPageSize: z.coerce.number().int().optional(),
});

const draftSchema = z.object({
  surname: z.string().max(80).optional().default(""),
  givenName: z.string().max(80).optional().default(""),
  nationalityId: z.string().max(40).optional().default(""),
  birthCountryId: z.string().max(40).optional().default(""),
  birthDate: z.string().max(20).optional().default(""),
  sexCode: z.string().max(10).optional().default(""),
  livingCountryId: z.string().max(40).optional().default(""),
  fromCountryId: z.string().max(40).optional().default(""),
  arrivalReasonCode: z.string().max(20).optional().default("9"),
  arrivalDate: z.string().max(20).optional().default(""),
  stayPeriod: z.coerce.number().int().min(1).max(365).optional().default(90),
  applicantPersonCode: z.string().max(20).optional().default("2"),
  comments: z.string().max(1000).optional().default(""),
  language: z.string().max(4).optional().default("1"),
  documentNumber: z.string().max(40).optional().default(""),
  documentImages: z.array(z.string()).max(8).optional().default([]),
  hasVisa: z.boolean().optional().default(false),
  visaNumber: z.string().max(40).optional().default(""),
  multiplicityCode: z.string().max(20).optional().default(""),
  visaDurationOfStay: z.string().max(20).optional().default(""),
  visaIssDate: z.string().max(20).optional().default(""),
  visaExpDate: z.string().max(20).optional().default(""),
  visaImage: z.string().max(8_000_000).optional().default(""),
  dependants: z
    .array(
      z.object({
        surname: z.string().max(80),
        givenName: z.string().max(80),
        birthDate: z.string().max(20),
        sexCode: z.string().max(10),
        relationTypeCode: z.string().max(20),
      }),
    )
    .max(12)
    .optional()
    .default([]),
  addressId: z.string().max(80).optional().default(""),
  placeOfResidenceDocumentsCheck: z.boolean().optional().default(false),
});

function asId(value: unknown): string {
  return Array.isArray(value) ? String(value[0] ?? "") : String(value ?? "");
}

function fail(err: unknown): never {
  if (err instanceof EregPortalError) {
    throw new HttpException({ error: err.message, errors: err.errors }, err.status);
  }
  if (err instanceof Error && "status" in err) {
    const status = Number((err as { status?: number }).status) || 400;
    throw new HttpException({ error: err.message }, status);
  }
  throw err;
}

async function quietOrFail(err: unknown) {
  const serviceWindow = await readServiceWindow();
  const quiet = quietPortalResult(err, serviceWindow);
  if (quiet) return quiet;
  return fail(err);
}

@Controller()
@UseGuards(HotelStaffGuard)
export class MigrationEregController {
  private gate(session: SatelliteStaffSessionPayload, write: boolean) {
    assertPermission(session, write ? PERMISSIONS.MIGRATION_REG_WRITE : PERMISSIONS.MIGRATION_REG_READ);
    return requireHotelModule("hotel_migration_pro", session.organizationId);
  }

  @Get("api/migration/ereg/settings")
  @HttpCode(200)
  getSettings(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      return serialize(await getMigrationSettingsView());
    });
  }

  @Put("api/migration/ereg/settings")
  @HttpCode(200)
  putSettings(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      try {
        const body = settingsSchema.parse(httpReq.body ?? {});
        return serialize(await saveMigrationSettingsView(body));
      } catch (err) {
        fail(err);
      }
    });
  }

  @Get("api/migration/ereg/session")
  @HttpCode(200)
  sessionView(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      return serialize(await eregSessionView());
    });
  }

  @Get("api/migration/ereg/captcha")
  @HttpCode(200)
  captcha(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      const requester = String(httpReq.query.requester ?? "registrationCaptcha");
      const kind = requester === "searchByDocCaptcha" ? "searchByDocCaptcha" : "registrationCaptcha";
      try {
        return serialize(await eregCaptcha(kind));
      } catch (err) {
        fail(err);
      }
    });
  }

  @Post("api/migration/ereg/two-factor")
  @HttpCode(200)
  twoFactor(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      const captcha = z.object({ captcha: z.string().min(1).max(20) }).parse(httpReq.body ?? {}).captcha;
      try {
        return serialize(await eregRequestTwoFactor(captcha));
      } catch (err) {
        return serialize(await quietOrFail(err));
      }
    });
  }

  @Post("api/migration/ereg/sign-in")
  @HttpCode(200)
  signIn(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      const body = z
        .object({ captcha: z.string().min(1).max(20), twoFactorCode: z.string().min(1).max(20) })
        .parse(httpReq.body ?? {});
      try {
        return serialize(await eregSignIn(body.captcha, body.twoFactorCode));
      } catch (err) {
        return serialize(await quietOrFail(err));
      }
    });
  }

  @Post("api/migration/ereg/two-factor/resend")
  @HttpCode(200)
  resend(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      try {
        return serialize(await eregResendTwoFactor());
      } catch (err) {
        return serialize(await quietOrFail(err));
      }
    });
  }

  @Post("api/migration/ereg/catalogs/refresh")
  @HttpCode(200)
  catalogs(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      try {
        return serialize(await eregRefreshCatalogs());
      } catch (err) {
        fail(err);
      }
    });
  }

  @Post("api/migration/ereg/poll")
  @HttpCode(200)
  poll(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      const force = z.object({ force: z.boolean().optional() }).parse(httpReq.body ?? {}).force === true;
      return serialize(await pollEregPortal(force));
    });
  }

  @Post("api/migration/ereg/sync")
  @HttpCode(200)
  sync(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      try {
        return serialize(await eregSyncStatuses());
      } catch (err) {
        fail(err);
      }
    });
  }

  @Post("api/migration/ereg/defer")
  @HttpCode(200)
  defer(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      return serialize(await deferEregUntilWindow());
    });
  }

  @Post("api/migration/ereg/send-queued")
  @HttpCode(200)
  sendQueued(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      const ids = z.object({ ids: z.array(z.string().min(1).max(80)).max(50).optional() }).parse(httpReq.body ?? {}).ids;
      try {
        return serialize(await sendQueuedApplications(ids));
      } catch (err) {
        return serialize(await quietOrFail(err));
      }
    });
  }

  @Get("api/migration/ereg/addresses")
  @HttpCode(200)
  addresses(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      return serialize(await eregAddresses());
    });
  }

  @Get("api/migration/ereg/applications")
  @HttpCode(200)
  applications(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      const status = typeof httpReq.query.status === "string" ? httpReq.query.status : undefined;
      const tab = typeof httpReq.query.tab === "string" ? httpReq.query.tab : undefined;
      const q = typeof httpReq.query.q === "string" ? httpReq.query.q : undefined;
      return serialize(await listEregQueue({ status, tab, q }));
    });
  }

  @Get("api/migration/ereg/applications/:id")
  @HttpCode(200)
  application(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      try {
        return serialize(await getEregDraft(asId(httpReq.params.id)));
      } catch (err) {
        fail(err);
      }
    });
  }

  @Put("api/migration/ereg/applications/:id")
  @HttpCode(200)
  saveDraft(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      const draft = draftSchema.parse(httpReq.body ?? {});
      try {
        return serialize(await saveEregDraft(asId(httpReq.params.id), { ...DEFAULT_EREG_DRAFT, ...draft }));
      } catch (err) {
        fail(err);
      }
    });
  }

  @Get("api/migration/ereg/applications/:id/history")
  @HttpCode(200)
  history(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      return serialize(await listEregHistory(asId(httpReq.params.id)));
    });
  }

  @Post("api/migration/ereg/applications/:id/edit")
  @HttpCode(200)
  edit(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      try {
        return serialize(await editEregApplication(asId(httpReq.params.id)));
      } catch (err) {
        return serialize(await quietOrFail(err));
      }
    });
  }

  @Post("api/migration/ereg/applications/:id/send")
  @HttpCode(200)
  send(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      try {
        return serialize(await sendEregApplication(asId(httpReq.params.id)));
      } catch (err) {
        return serialize(await quietOrFail(err));
      }
    });
  }

  @Post("api/migration/ereg/applications/:id/terminate")
  @HttpCode(200)
  terminate(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      const date = z.object({ terminationDate: z.string().max(20).optional() }).parse(httpReq.body ?? {});
      try {
        return serialize(await changeEregApplication(asId(httpReq.params.id), "terminate", date.terminationDate));
      } catch (err) {
        fail(err);
      }
    });
  }

  @Post("api/migration/ereg/applications/:id/cancel")
  @HttpCode(200)
  cancel(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      try {
        return serialize(await changeEregApplication(asId(httpReq.params.id), "cancel"));
      } catch (err) {
        fail(err);
      }
    });
  }

  @Get("api/migration/ereg/applications/:id/notification")
  @HttpCode(200)
  notification(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      try {
        return serialize(await loadEregNotification(asId(httpReq.params.id)));
      } catch (err) {
        fail(err);
      }
    });
  }

  @Post("api/migration/ereg/applications/:id/notification/confirm")
  @HttpCode(200)
  confirmNote(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, true);
      try {
        return serialize(await confirmEregNotification(asId(httpReq.params.id)));
      } catch (err) {
        fail(err);
      }
    });
  }

  @Post("api/migration/ereg/search-by-document")
  @HttpCode(200)
  search(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await this.gate(session, false);
      const body = z
        .object({ documentNumber: z.string().min(3).max(40), captcha: z.string().min(1).max(20) })
        .parse(httpReq.body ?? {});
      try {
        return serialize(await searchEregByDocument(body.documentNumber, body.captcha));
      } catch (err) {
        fail(err);
      }
    });
  }
}
