import { z } from 'zod';

export const WEBSITE_BLOCK_IDS = [
  'hero',
  'booking_search',
  'buildings_overview',
  'rooms_showcase',
  'restaurant_info',
  'amenities_highlights',
  'gallery',
  'contacts',
] as const;

export type WebsiteBlockId = (typeof WEBSITE_BLOCK_IDS)[number];

const BLOCK_SET = new Set<string>(WEBSITE_BLOCK_IDS);

export type WebsiteBlock = { id: WebsiteBlockId; enabled: boolean };

export type WebsiteTheme = {
  primaryColor: string;
  accentColor: string;
  font: 'system' | 'serif' | 'sans';
  logoUrl: string;
  phone: string;
  email: string;
  address: string;
  socials: { label: string; url: string }[];
};

export type WebsiteHero = {
  title: string;
  subtitle: string;
  photoUrl: string;
  ctaLabel: string;
};

export type RestaurantSection = {
  name: string;
  cuisine: string;
  hours: string;
  description: string;
  photoUrl: string;
  menuUrl: string;
  reservationUrl: string;
  dishes: string[];
};

export type OtaBookingConfig = {
  mode: 'internal' | 'external';
  bookingUrl: string;
};

export type WebsiteDocument = {
  theme: WebsiteTheme;
  hero: WebsiteHero;
  blocks: WebsiteBlock[];
  restaurant: RestaurantSection;
  ota: OtaBookingConfig;
};

const hex = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => value === '' || /^https?:\/\//i.test(value), 'url must be http(s)');

export const themeSchema = z
  .object({
    primaryColor: hex,
    accentColor: hex,
    font: z.enum(['system', 'serif', 'sans']),
    logoUrl: z.string().trim().max(500).default(''),
    phone: z.string().trim().max(40).default(''),
    email: z.string().trim().max(120).default(''),
    address: z.string().trim().max(300).default(''),
    socials: z
      .array(z.object({ label: z.string().trim().min(1).max(40), url: httpUrl }).strict())
      .max(6)
      .default([]),
  })
  .strict();

export const heroSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    subtitle: z.string().trim().max(240).default(''),
    photoUrl: z.string().trim().max(500).default(''),
    ctaLabel: z.string().trim().max(40).default(''),
  })
  .strict();

export const restaurantSchema = z
  .object({
    name: z.string().trim().max(120).default(''),
    cuisine: z.string().trim().max(80).default(''),
    hours: z.string().trim().max(80).default(''),
    description: z.string().trim().max(2000).default(''),
    photoUrl: z.string().trim().max(500).default(''),
    menuUrl: httpUrl.default(''),
    reservationUrl: httpUrl.default(''),
    dishes: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
  })
  .strict();

export const otaSchema = z
  .object({
    mode: z.enum(['internal', 'external']),
    bookingUrl: httpUrl.default(''),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.mode === 'external' && !value.bookingUrl) {
      ctx.addIssue({ code: 'custom', message: 'External booking needs a URL', path: ['bookingUrl'] });
    }
  });

export const blocksSchema = z.array(
  z.object({ id: z.enum(WEBSITE_BLOCK_IDS), enabled: z.boolean() }).strict(),
);

export function defaultBlocks(): WebsiteBlock[] {
  return WEBSITE_BLOCK_IDS.map((id) => ({ id, enabled: true }));
}

export function normalizeBlocks(input: WebsiteBlock[]): WebsiteBlock[] {
  const seen = new Set<WebsiteBlockId>();
  const ordered: WebsiteBlock[] = [];
  for (const block of input) {
    if (!BLOCK_SET.has(block.id) || seen.has(block.id)) continue;
    seen.add(block.id);
    ordered.push({ id: block.id, enabled: block.enabled });
  }
  for (const id of WEBSITE_BLOCK_IDS) {
    if (!seen.has(id)) ordered.push({ id, enabled: false });
  }
  return ordered;
}

export function slugFromPropertyCode(code: string): string {
  const base = code
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  if (base.length >= 3) return base;
  const padded = `hotel-${base}`.replace(/-+$/g, '');
  return padded.slice(0, 48);
}

export function withSlugSuffix(slug: string, organizationId: string): string {
  const suffix = organizationId.replace(/-/g, '').slice(-6).toLowerCase();
  const room = 48 - suffix.length - 1;
  return `${slug.slice(0, Math.max(3, room))}-${suffix}`;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function assertWebsiteSlug(slug: string): string {
  const next = slug.trim().toLowerCase();
  if (!SLUG_RE.test(next) || next.length < 3 || next.length > 48) {
    throw Object.assign(new Error('Website slug must be 3-48 letters, digits, and hyphens'), {
      status: 400,
      code: 'HOTEL_SITE_SLUG',
    });
  }
  return next;
}

export function defaultTheme(input: {
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logoUrl?: string | null;
}): WebsiteTheme {
  return {
    primaryColor: '#1F4E79',
    accentColor: '#C4A35A',
    font: 'system',
    logoUrl: input.logoUrl?.trim() || '',
    phone: input.phone?.trim() || '',
    email: input.email?.trim() || '',
    address: input.address?.trim() || '',
    socials: [],
  };
}

export function buildWebsiteSeed(input: {
  hotelName: string;
  propertyCode: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logoUrl?: string | null;
}): { slug: string; document: WebsiteDocument } {
  const name = input.hotelName.trim() || 'Hotel';
  return {
    slug: slugFromPropertyCode(input.propertyCode || name),
    document: {
      theme: defaultTheme(input),
      hero: {
        title: name,
        subtitle: '',
        photoUrl: '',
        ctaLabel: '',
      },
      blocks: defaultBlocks(),
      restaurant: {
        name: '',
        cuisine: '',
        hours: '',
        description: '',
        photoUrl: '',
        menuUrl: '',
        reservationUrl: '',
        dishes: [],
      },
      ota: { mode: 'internal', bookingUrl: '' },
    },
  };
}

export function parseWebsiteDocument(raw: {
  themeJson: string;
  heroJson: string;
  blocksJson: string;
  restaurantSectionJson: string;
  otaBookingConfigJson: string;
}): WebsiteDocument {
  const theme = themeSchema.parse(JSON.parse(raw.themeJson));
  const hero = heroSchema.parse(JSON.parse(raw.heroJson));
  const blocks = normalizeBlocks(blocksSchema.parse(JSON.parse(raw.blocksJson)));
  const restaurant = restaurantSchema.parse(JSON.parse(raw.restaurantSectionJson));
  const ota = otaSchema.parse(JSON.parse(raw.otaBookingConfigJson));
  return { theme, hero, blocks, restaurant, ota };
}

export function stringifyWebsiteDocument(document: WebsiteDocument): {
  themeJson: string;
  heroJson: string;
  blocksJson: string;
  restaurantSectionJson: string;
  otaBookingConfigJson: string;
} {
  const theme = themeSchema.parse(document.theme);
  const hero = heroSchema.parse(document.hero);
  const blocks = normalizeBlocks(document.blocks);
  const restaurant = restaurantSchema.parse(document.restaurant);
  const ota = otaSchema.parse(document.ota);
  return {
    themeJson: JSON.stringify(theme),
    heroJson: JSON.stringify(hero),
    blocksJson: JSON.stringify(blocks),
    restaurantSectionJson: JSON.stringify(restaurant),
    otaBookingConfigJson: JSON.stringify(ota),
  };
}
