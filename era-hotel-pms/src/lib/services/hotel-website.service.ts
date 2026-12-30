import {
  CronOrganizationListError,
  SatelliteOrganizationUnboundError,
  listCronOrganizationIds,
  runWithSatelliteTenant,
} from '@era/satellite-kit';
import { catalogLabel } from '@/lib/catalog-label';
import { fetchHotelPoolOrganizationIds } from '@/lib/cron-organization-ids';
import { parseHotelNoon } from '@/lib/hotel-calendar';
import { enabledAmenityCodes, parseAmenities, parsePhotos, pickLocalizedText } from '@/lib/hotel-amenities';
import { prisma } from '@/lib/prisma';
import { requestOrganizationId } from '@/lib/request-organization';
import { bookIbe } from '@/lib/channel/ibe.service';
import { getChannelAvailability } from '@/lib/services/channel.service';
import { getHotelPolicy, updateHotelPolicy } from '@/lib/services/hotel-policy.service';
import { quoteReservationStay } from '@/lib/services/pricing-quote.service';
import { StayRestrictionError } from '@/lib/services/rate-restriction-core';
import { assertStayRateRestrictions } from '@/lib/services/rate-restrictions.service';
import {
  assertWebsiteSlug,
  buildWebsiteSeed,
  parseWebsiteDocument,
  stringifyWebsiteDocument,
  withSlugSuffix,
  type OtaBookingConfig,
  type WebsiteDocument,
} from '@/lib/hotel-website-content';

export function hotelSiteHidden(): never {
  throw Object.assign(new Error('Hotel website was not found'), {
    status: 404,
    code: 'HOTEL_SITE_NOT_FOUND',
  });
}

export function assertHotelWebsitePublic(input: { moduleEnabled: boolean; published: boolean }): void {
  if (!input.moduleEnabled || !input.published) hotelSiteHidden();
}

function siteUnavailable(err: unknown): never {
  if (err instanceof CronOrganizationListError || err instanceof SatelliteOrganizationUnboundError) {
    throw Object.assign(new Error('Hotel website registry is unavailable'), {
      status: 503,
      code: 'HOTEL_SITE_UNAVAILABLE',
    });
  }
  throw err;
}

export async function findOrgIdByWebsiteSlug(slug: string): Promise<string | null> {
  let organizationIds: string[];
  try {
    organizationIds = await listCronOrganizationIds(fetchHotelPoolOrganizationIds);
  } catch (err) {
    siteUnavailable(err);
  }
  for (const organizationId of organizationIds) {
    const row = await runWithSatelliteTenant({ organizationId }, async () =>
      prisma.hotelWebsiteConfig.findFirst({
        where: { slug },
        select: { organizationId: true },
      }),
    );
    if (row) return row.organizationId;
  }
  return null;
}

async function requirePublicOrg(slug: string): Promise<string> {
  const organizationId = await findOrgIdByWebsiteSlug(slug);
  if (!organizationId) hotelSiteHidden();
  return organizationId;
}

function presentConfig(row: {
  id: string;
  slug: string;
  enabled: boolean;
  themeJson: string;
  heroJson: string;
  blocksJson: string;
  restaurantSectionJson: string;
  otaBookingConfigJson: string;
}) {
  return {
    id: row.id,
    slug: row.slug,
    enabled: row.enabled,
    ...parseWebsiteDocument(row),
  };
}

export async function readWebsiteAdmin() {
  const policy = await getHotelPolicy();
  const row = await prisma.hotelWebsiteConfig.findFirst();
  return {
    hotelWebsiteBuilderEnabled: policy.hotelWebsiteBuilderEnabled,
    config: row ? presentConfig(row) : null,
  };
}

export async function ensureHotelWebsiteSeed(): Promise<void> {
  const existing = await prisma.hotelWebsiteConfig.findFirst({ select: { id: true } });
  if (existing) return;
  const { ensureHotelProfile } = await import('@/lib/services/hotel.service');
  const profile = await ensureHotelProfile();
  const orgId = requestOrganizationId();
  const seed = buildWebsiteSeed({
    hotelName: profile.name,
    propertyCode: profile.propertyCode,
    phone: profile.phone,
    email: profile.email,
    address: profile.address,
    logoUrl: profile.logoPath,
  });
  let slug = seed.slug;
  try {
    const owner = await findOrgIdByWebsiteSlug(slug);
    if (owner && owner !== orgId) slug = withSlugSuffix(slug, orgId);
  } catch {
    slug = withSlugSuffix(slug, orgId);
  }
  const stored = stringifyWebsiteDocument(seed.document);
  await prisma.hotelWebsiteConfig.create({
    data: {
      slug,
      enabled: true,
      ...stored,
    },
  });
}

export async function enableHotelWebsiteModule(enabled: boolean) {
  const before = await getHotelPolicy();
  if (enabled && !before.hotelWebsiteBuilderEnabled) {
    await ensureHotelWebsiteSeed();
  }
  return updateHotelPolicy({ hotelWebsiteBuilderEnabled: enabled });
}

export type WebsitePatch = {
  slug?: string;
  enabled?: boolean;
  theme?: WebsiteDocument['theme'];
  hero?: WebsiteDocument['hero'];
  blocks?: WebsiteDocument['blocks'];
  restaurant?: WebsiteDocument['restaurant'];
  ota?: OtaBookingConfig;
};

export async function updateWebsiteAdmin(patch: WebsitePatch) {
  const policy = await getHotelPolicy();
  if (!policy.hotelWebsiteBuilderEnabled) {
    throw Object.assign(new Error('Hotel website builder is turned off'), {
      status: 403,
      code: 'HOTEL_SITE_DISABLED',
    });
  }
  await ensureHotelWebsiteSeed();
  const current = await prisma.hotelWebsiteConfig.findFirst();
  if (!current) hotelSiteHidden();
  const document = parseWebsiteDocument(current);
  const nextDocument: WebsiteDocument = {
    theme: patch.theme ?? document.theme,
    hero: patch.hero ?? document.hero,
    blocks: patch.blocks ?? document.blocks,
    restaurant: patch.restaurant ?? document.restaurant,
    ota: patch.ota ?? document.ota,
  };
  const stored = stringifyWebsiteDocument(nextDocument);
  let slug = current.slug;
  if (patch.slug !== undefined) {
    slug = assertWebsiteSlug(patch.slug);
    if (slug !== current.slug) {
      const owner = await findOrgIdByWebsiteSlug(slug);
      if (owner && owner !== current.organizationId) {
        throw Object.assign(new Error('Website slug is already used'), {
          status: 409,
          code: 'HOTEL_SITE_SLUG_TAKEN',
        });
      }
    }
  }
  const saved = await prisma.hotelWebsiteConfig.update({
    where: { id: current.id },
    data: {
      slug,
      enabled: patch.enabled ?? current.enabled,
      ...stored,
    },
  });
  return presentConfig(saved);
}

type PublicRoomType = {
  id: string;
  code: string;
  name: string;
  description: string;
  amenities: string[];
  photos: string[];
  adultCapacity: number;
  childCapacity: number;
  buildingIds: string[];
  buildingName: string | null;
};

async function loadPublicCatalog(locale: string) {
  const [profile, buildings, roomTypes] = await Promise.all([
    prisma.hotelProfile.findFirst(),
    prisma.hotelBuilding.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    }),
    prisma.roomType.findMany({
      where: { active: true },
      orderBy: { code: 'asc' },
      include: {
        building: { select: { id: true, name: true, code: true, serviceStatus: true } },
        rooms: {
          where: { deleted: false },
          select: { buildingId: true },
        },
      },
    }),
  ]);
  const types: PublicRoomType[] = roomTypes.map((row) => {
    const amenities = parseAmenities(row.amenitiesJson);
    const photos = parsePhotos(row.photosJson);
    const buildingIds = [
      ...new Set(
        [...row.rooms.map((room) => room.buildingId), row.buildingId].filter((id): id is string => Boolean(id)),
      ),
    ];
    return {
      id: row.id,
      code: row.code,
      name: catalogLabel(row, locale),
      description: pickLocalizedText(row, locale),
      amenities: enabledAmenityCodes(amenities),
      photos,
      adultCapacity: row.adultCapacity,
      childCapacity: row.childCapacity,
      buildingIds,
      buildingName: row.building?.name ?? null,
    };
  });
  return { profile, buildings, types };
}

export async function readPublicWebsite(slug: string, locale: string) {
  const organizationId = await requirePublicOrg(slug);
  return runWithSatelliteTenant({ organizationId }, async () => {
    const policy = await getHotelPolicy();
    const row = await prisma.hotelWebsiteConfig.findFirst({ where: { slug } });
    assertHotelWebsitePublic({
      moduleEnabled: policy.hotelWebsiteBuilderEnabled,
      published: row?.enabled === true,
    });
    if (!row) hotelSiteHidden();
    const document = parseWebsiteDocument(row);
    const catalog = await loadPublicCatalog(locale);
    return {
      slug: row.slug,
      hotelName: catalog.profile?.name ?? document.hero.title,
      currency: catalog.profile?.currency ?? 'AZN',
      document,
      buildings: catalog.buildings.map((building) => ({
        id: building.id,
        code: building.code,
        name: building.name,
        description: building.description,
        floorsCount: building.floorsCount,
        address: building.address,
        photoUrl: building.photoUrl,
        serviceStatus: building.serviceStatus,
        bookable: building.serviceStatus === 'ACTIVE',
      })),
      roomTypes: catalog.types,
    };
  });
}

export async function readPublicRoom(slug: string, roomTypeId: string, locale: string) {
  const site = await readPublicWebsite(slug, locale);
  const roomType = site.roomTypes.find((row) => row.id === roomTypeId);
  if (!roomType) hotelSiteHidden();
  return {
    slug: site.slug,
    hotelName: site.hotelName,
    currency: site.currency,
    theme: site.document.theme,
    ota: site.document.ota,
    buildings: site.buildings,
    roomType,
  };
}

export async function searchPublicWebsite(input: {
  slug: string;
  locale: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  buildingId?: string | null;
}) {
  const organizationId = await requirePublicOrg(input.slug);
  return runWithSatelliteTenant({ organizationId }, async () => {
    const policy = await getHotelPolicy();
    const row = await prisma.hotelWebsiteConfig.findFirst({ where: { slug: input.slug } });
    assertHotelWebsitePublic({
      moduleEnabled: policy.hotelWebsiteBuilderEnabled,
      published: row?.enabled === true,
    });
    const checkInKey = input.checkIn.slice(0, 10);
    const checkOutKey = input.checkOut.slice(0, 10);
    if (!(checkOutKey > checkInKey)) {
      throw Object.assign(new Error('Check-out must be after check-in'), { status: 400, code: 'HOTEL_SITE_DATES' });
    }
    const checkIn = parseHotelNoon(checkInKey);
    const checkOut = parseHotelNoon(checkOutKey);
    if (input.buildingId) {
      const building = await prisma.hotelBuilding.findUnique({ where: { id: input.buildingId } });
      if (!building || !building.isActive) {
        throw Object.assign(new Error('Building not found'), { status: 400, code: 'BUILDING_NOT_FOUND' });
      }
      if (building.serviceStatus !== 'ACTIVE') {
        return { offers: [], buildingClosed: true, nights: 0, currency: 'AZN' };
      }
    }
    const catalog = await loadPublicCatalog(input.locale);
    const matrix = await getChannelAvailability(checkIn, checkOut);
    const plans = await prisma.ratePlan.findMany({
      where: { active: true, medicalFlag: false },
      orderBy: { code: 'asc' },
      take: 40,
    });
    const offers = [];
    let blockedByRestrictions = 0;
    for (const rt of matrix) {
      const card = catalog.types.find((row) => row.id === rt.roomTypeId);
      if (!card) continue;
      if (input.adults > card.adultCapacity) continue;
      if (input.children > card.childCapacity) continue;
      if (input.buildingId && !card.buildingIds.includes(input.buildingId)) continue;
      const minAvail = rt.days.length ? Math.min(...rt.days.map((day) => day.available)) : 0;
      if (minAvail <= 0) continue;
      for (const plan of plans) {
        if (plan.roomTypeId && plan.roomTypeId !== rt.roomTypeId) continue;
        try {
          await assertStayRateRestrictions({
            roomTypeId: rt.roomTypeId,
            ratePlanId: plan.id,
            checkIn,
            checkOut,
          });
        } catch (err) {
          if (err instanceof StayRestrictionError) {
            blockedByRestrictions += 1;
            continue;
          }
          throw err;
        }
        try {
          const quote = await quoteReservationStay({
            ratePlanId: plan.id,
            roomTypeId: rt.roomTypeId,
            checkInDate: checkIn,
            checkOutDate: checkOut,
            guests: input.adults + input.children,
          });
          offers.push({
            roomTypeId: card.id,
            roomTypeCode: card.code,
            roomTypeName: card.name,
            description: card.description,
            amenities: card.amenities,
            photos: card.photos,
            buildingId: card.buildingIds[0] ?? null,
            buildingName: card.buildingName,
            adultCapacity: card.adultCapacity,
            ratePlanId: plan.id,
            ratePlanCode: plan.code,
            ratePlanName: catalogLabel(plan, input.locale),
            available: minAvail,
            totalAmount: quote.totalAmount,
            currency: quote.currency,
          });
        } catch {
          /* unquotable rate */
        }
      }
    }
    return {
      offers,
      buildingClosed: false,
      nights: matrix[0]?.days.length ?? 0,
      currency: catalog.profile?.currency ?? 'AZN',
      blockedByRestrictions,
    };
  });
}

export async function bookPublicWebsite(input: {
  slug: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  guestName: string;
  guestEmail?: string;
  guestPhone?: string;
  idempotencyKey: string;
  buildingId?: string | null;
}) {
  const organizationId = await requirePublicOrg(input.slug);
  return runWithSatelliteTenant({ organizationId }, async () => {
    const policy = await getHotelPolicy();
    const row = await prisma.hotelWebsiteConfig.findFirst({ where: { slug: input.slug } });
    assertHotelWebsitePublic({
      moduleEnabled: policy.hotelWebsiteBuilderEnabled,
      published: row?.enabled === true,
    });
    if (!row) hotelSiteHidden();
    const document = parseWebsiteDocument(row);
    const checkInKey = input.checkIn.slice(0, 10);
    const checkOutKey = input.checkOut.slice(0, 10);
    if (!(checkOutKey > checkInKey)) {
      throw Object.assign(new Error('Check-out must be after check-in'), { status: 400, code: 'HOTEL_SITE_DATES' });
    }
    if (document.ota.mode === 'external') {
      const url = new URL(document.ota.bookingUrl);
      url.searchParams.set('checkIn', checkInKey);
      url.searchParams.set('checkOut', checkOutKey);
      url.searchParams.set('adults', String(input.adults));
      url.searchParams.set('children', String(input.children));
      url.searchParams.set('roomTypeId', input.roomTypeId);
      return { action: 'redirect' as const, url: url.toString() };
    }
    const nights = Math.max(1, Math.round((parseHotelNoon(checkOutKey).getTime() - parseHotelNoon(checkInKey).getTime()) / 86_400_000));
    const booked = await bookIbe({
      roomTypeId: input.roomTypeId,
      ratePlanId: input.ratePlanId,
      from: checkInKey,
      nights,
      adults: input.adults,
      children: input.children,
      guestName: input.guestName,
      guestEmail: input.guestEmail,
      guestPhone: input.guestPhone,
      idempotencyKey: `site-${input.idempotencyKey}`,
    });
    return {
      action: 'booked' as const,
      reservationId: booked.reservation.id,
      idempotent: booked.idempotent,
    };
  });
}

