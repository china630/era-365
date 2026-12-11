import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import {
  bookPublicWebsite,
  readPublicRoom,
  readPublicWebsite,
  searchPublicWebsite,
} from '@/lib/services/hotel-website.service';

const searchSchema = z
  .object({
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    adults: z.coerce.number().int().min(1).max(12).default(1),
    children: z.coerce.number().int().min(0).max(12).default(0),
    buildingId: z.string().uuid().optional(),
    locale: z.string().max(8).optional(),
  })
  .strict();

const bookSchema = z
  .object({
    roomTypeId: z.string().uuid(),
    ratePlanId: z.string().uuid(),
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    adults: z.number().int().min(1).max(12),
    children: z.number().int().min(0).max(12).default(0),
    guestName: z.string().trim().min(2).max(120),
    guestEmail: z.string().trim().email().max(120).optional(),
    guestPhone: z.string().trim().max(32).optional(),
    idempotencyKey: z.string().trim().min(8).max(80).regex(/^[a-zA-Z0-9_-]+$/),
    buildingId: z.string().uuid().optional(),
  })
  .strict();

function localeOf(value: string | undefined): string {
  const lang = (value ?? 'en').slice(0, 2).toLowerCase();
  return lang === 'az' || lang === 'ru' || lang === 'en' ? lang : 'en';
}

@Controller()
export class PublicSiteController {
  @Get('api/public/site/:slug')
  @HttpCode(200)
  site(@Param('slug') slug: string, @Query('locale') locale?: string) {
    return readPublicWebsite(slug, localeOf(locale));
  }

  @Get('api/public/site/:slug/rooms/:roomTypeId')
  @HttpCode(200)
  room(
    @Param('slug') slug: string,
    @Param('roomTypeId') roomTypeId: string,
    @Query('locale') locale?: string,
  ) {
    return readPublicRoom(slug, roomTypeId, localeOf(locale));
  }

  @Get('api/public/site/:slug/search')
  @HttpCode(200)
  search(@Param('slug') slug: string, @Query() query: Record<string, string>) {
    const parsed = searchSchema.parse(query);
    return searchPublicWebsite({
      slug,
      locale: localeOf(parsed.locale),
      checkIn: parsed.checkIn,
      checkOut: parsed.checkOut,
      adults: parsed.adults,
      children: parsed.children,
      buildingId: parsed.buildingId,
    });
  }

  @Post('api/public/site/:slug/book')
  @HttpCode(200)
  book(@Param('slug') slug: string, @Body() body: unknown) {
    const parsed = bookSchema.parse(body);
    return bookPublicWebsite({ slug, ...parsed });
  }
}
