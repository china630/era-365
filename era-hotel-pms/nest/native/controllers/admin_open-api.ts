import { Body, Controller, Delete, Get, HttpCode, HttpException, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { SatelliteStaffSessionPayload } from '@era/satellite-kit';
import type { Request } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertPermission } from '@/lib/auth/require';
import {
  createApiKey,
  createWebhookEndpoint,
  deleteWebhookEndpoint,
  listApiKeys,
  listWebhookDeliveries,
  listWebhookEndpoints,
  retryWebhookDelivery,
  revokeApiKey,
  rotateWebhookSecret,
  sendTestWebhook,
  updateWebhookEndpoint,
} from '@/lib/open-api/admin.service';
import { OPEN_API_SCOPES, HOTEL_WEBHOOK_EVENTS } from '@/lib/open-api/catalogue';
import { OpenApiError } from '@/lib/open-api/errors';
import { serialize } from '@/lib/serialize';
import { Staff } from '../decorators/staff-session.decorator';
import { HotelStaffGuard } from '../guards/staff.guard';
import { withHotelTenant } from '../tenant';

function mapOpen(err: unknown): never {
  if (err instanceof OpenApiError) {
    throw new HttpException({ error: err.message, code: err.code, ...err.extra }, err.status);
  }
  throw err;
}

async function withOpenApiAdminTenant<T>(
  session: SatelliteStaffSessionPayload,
  fn: () => Promise<T>,
): Promise<T> {
  return withHotelTenant(session, async () => {
    assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
    try {
      return serialize(await fn());
    } catch (err) {
      mapOpen(err);
    }
  });
}

function search(req: Request): URLSearchParams {
  return new URL(req.originalUrl ?? req.url ?? '/', 'http://127.0.0.1').searchParams;
}

const keySchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    scopes: z.array(z.enum(OPEN_API_SCOPES)).min(1).max(OPEN_API_SCOPES.length),
    expiresAt: z.string().datetime().nullish(),
  })
  .strict();

const webhookSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    url: z.string().trim().min(8).max(500),
    events: z.array(z.enum(HOTEL_WEBHOOK_EVENTS)).min(1).max(HOTEL_WEBHOOK_EVENTS.length),
  })
  .strict();

const webhookPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    url: z.string().trim().min(8).max(500).optional(),
    events: z.array(z.enum(HOTEL_WEBHOOK_EVENTS)).min(1).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminOpenApiController {
  @Get('api/admin/open-api/keys')
  @HttpCode(200)
  keys(@Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => listApiKeys());
  }

  @Post('api/admin/open-api/keys')
  @HttpCode(201)
  createKey(@Body() body: unknown, @Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => {
      const parsed = keySchema.parse(body);
      return createApiKey({
        name: parsed.name,
        scopes: parsed.scopes,
        expiresAt: parsed.expiresAt ? new Date(parsed.expiresAt) : null,
        createdBy: session.sub,
      });
    });
  }

  @Post('api/admin/open-api/keys/:id/revoke')
  @HttpCode(200)
  revoke(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => revokeApiKey(id));
  }

  @Get('api/admin/open-api/webhooks')
  @HttpCode(200)
  webhooks(@Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => listWebhookEndpoints());
  }

  @Post('api/admin/open-api/webhooks')
  @HttpCode(201)
  createWebhook(@Body() body: unknown, @Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => createWebhookEndpoint(webhookSchema.parse(body)));
  }

  @Patch('api/admin/open-api/webhooks/:id')
  @HttpCode(200)
  patchWebhook(@Param('id') id: string, @Body() body: unknown, @Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => updateWebhookEndpoint(id, webhookPatchSchema.parse(body)));
  }

  @Delete('api/admin/open-api/webhooks/:id')
  @HttpCode(200)
  deleteWebhook(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => deleteWebhookEndpoint(id));
  }

  @Post('api/admin/open-api/webhooks/:id/rotate-secret')
  @HttpCode(200)
  rotate(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => rotateWebhookSecret(id));
  }

  @Post('api/admin/open-api/webhooks/:id/test')
  @HttpCode(200)
  test(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => sendTestWebhook(id));
  }

  @Get('api/admin/open-api/deliveries')
  @HttpCode(200)
  deliveries(@Req() req: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const q = search(req);
    const limit = Number(q.get('limit') ?? '50');
    return withOpenApiAdminTenant(session, () =>
      listWebhookDeliveries({
        endpointId: q.get('endpointId') ?? undefined,
        status: q.get('status') ?? undefined,
        limit: Number.isFinite(limit) ? limit : 50,
      }),
    );
  }

  @Post('api/admin/open-api/deliveries/:id/retry')
  @HttpCode(200)
  retry(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withOpenApiAdminTenant(session, () => retryWebhookDelivery(id));
  }
}
