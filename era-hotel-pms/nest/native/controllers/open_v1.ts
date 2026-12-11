import { Body, Controller, Get, HttpCode, HttpException, Param, Post, Req } from '@nestjs/common';
import { isOrganizationPlacementFrozen, placementFrozenJsonBody, runWithSatelliteTenant } from '@era/satellite-kit';
import type { Request } from 'express';
import { z } from 'zod';
import { presentedApiKey } from '@/lib/open-api/api-key';
import { authenticateOpenApiKey } from '@/lib/open-api/authenticate';
import type { OpenApiScope } from '@/lib/open-api/catalogue';
import { OpenApiError } from '@/lib/open-api/errors';
import { hotelOpenApiDocument } from '@/lib/open-api/openapi-document';
import {
  getOpenReservation,
  listKeycardAcks,
  listOpenBuildings,
  listOpenReservations,
  listOpenRooms,
  readOpenAvailability,
  recordKeycardAck,
} from '@/lib/open-api/read-model';
import { serialize } from '@/lib/serialize';

function mapOpen(err: unknown): never {
  if (err instanceof OpenApiError) {
    throw new HttpException({ error: err.message, code: err.code, ...err.extra }, err.status);
  }
  throw err;
}

async function withKey<T>(req: Request, scope: OpenApiScope | null, fn: () => Promise<T>): Promise<T> {
  let principal: { organizationId: string };
  try {
    principal = await authenticateOpenApiKey(presentedApiKey(req), scope);
  } catch (err) {
    mapOpen(err);
  }
  const method = (req.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && isOrganizationPlacementFrozen(principal.organizationId)) {
    throw new HttpException(placementFrozenJsonBody(), 423);
  }
  return runWithSatelliteTenant({ organizationId: principal.organizationId }, async () => {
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

const ackSchema = z
  .object({
    reservationId: z.string().uuid(),
    action: z.enum(['ISSUE', 'REVOKE', 'RECODE']),
    status: z.enum(['ACCEPTED', 'FAILED']),
    roomNumber: z.string().trim().max(32).nullish(),
    vendor: z.string().trim().max(80).nullish(),
    vendorRef: z.string().trim().max(120).nullish(),
    message: z.string().trim().max(500).nullish(),
    clientEventId: z.string().trim().min(8).max(80).nullish(),
  })
  .strict();

@Controller()
export class OpenV1Controller {
  @Get('api/open/v1/openapi.json')
  @HttpCode(200)
  spec(@Req() req: Request) {
    return withKey(req, null, async () => hotelOpenApiDocument());
  }

  @Get('api/open/v1/buildings')
  @HttpCode(200)
  buildings(@Req() req: Request) {
    return withKey(req, 'buildings:read', () => listOpenBuildings());
  }

  @Get('api/open/v1/rooms')
  @HttpCode(200)
  rooms(@Req() req: Request) {
    return withKey(req, 'rooms:read', () => listOpenRooms());
  }

  @Get('api/open/v1/availability')
  @HttpCode(200)
  availability(@Req() req: Request) {
    const q = search(req);
    const from = q.get('from') ?? '';
    const to = q.get('to') ?? '';
    return withKey(req, 'availability:read', () => readOpenAvailability(from, to));
  }

  @Get('api/open/v1/reservations')
  @HttpCode(200)
  reservations(@Req() req: Request) {
    const q = search(req);
    const limit = Number(q.get('limit') ?? '50');
    return withKey(req, 'reservations:read', () =>
      listOpenReservations({
        status: q.get('status') ?? undefined,
        from: q.get('from') ?? undefined,
        to: q.get('to') ?? undefined,
        roomNumber: q.get('roomNumber') ?? undefined,
        limit: Number.isFinite(limit) ? limit : 50,
      }),
    );
  }

  @Get('api/open/v1/reservations/:id')
  @HttpCode(200)
  reservation(@Req() req: Request, @Param('id') id: string) {
    return withKey(req, 'reservations:read', () => getOpenReservation(id));
  }

  @Get('api/open/v1/keycards')
  @HttpCode(200)
  keycards(@Req() req: Request) {
    const reservationId = search(req).get('reservationId') ?? '';
    return withKey(req, 'keycards:read', () => listKeycardAcks(reservationId));
  }

  @Post('api/open/v1/keycards/ack')
  @HttpCode(200)
  ack(@Req() req: Request, @Body() body: unknown) {
    return withKey(req, 'keycards:write', async () => recordKeycardAck(ackSchema.parse(body)));
  }
}
