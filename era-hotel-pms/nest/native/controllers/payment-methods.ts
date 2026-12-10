import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hotelDeskPaymentMethods, hotelGuestTenders } from '@/lib/org-payment-methods';
import { listPaymentMethodsForSatellite, paymentMethodsSynced } from '@era/satellite-kit';
import { requestOrganizationId } from '@/lib/request-organization';


@Controller()
@UseGuards(HotelStaffGuard)
export class PaymentMethodsController {
  @Get("api/payment-methods")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const guestOnly = requestUrl.searchParams.get('guest') === '1';
    const organizationId = requestOrganizationId();
    const locale = (nestHeader(httpReq, 'accept-language') ?? 'en').slice(0, 2);
    const loc = locale === 'az' || locale === 'ru' ? locale : 'en';

    if (paymentMethodsSynced(organizationId)) {
      const rows = listPaymentMethodsForSatellite({
        organizationId,
        satelliteKey: 'hotel',
      });
      const codes = guestOnly
        ? rows.filter(
            (r) =>
              r.code !== 'DEPOSIT' &&
              r.code !== 'CL_AGENCY' &&
              r.code !== 'CL_COMPANY' &&
              r.code !== 'COMPANY_ACCOUNT',
          )
        : rows;
      return {
        synced: true,
        methods: codes.map((row) => ({
          code: row.code,
          label: loc === 'az' ? row.nameAz : loc === 'ru' ? row.nameRu : row.nameEn,
          fiscalHint: row.fiscalHint,
          fiscalDeviceId: row.fiscalDeviceId,
        })),
      };
    }

    const codes = guestOnly ? hotelGuestTenders() : hotelDeskPaymentMethods();
    return {
      synced: false,
      methods: codes.map((code) => ({
        code,
        label: code,
        fiscalHint: code === 'CASH' ? 'CASH' : code === 'CARD' || code === 'EPOINT' ? 'CARD' : 'NONE',
        fiscalDeviceId: null,
      })),
    };
    });
  }
}
