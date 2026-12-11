import { z } from 'zod';

/** Standard room amenities. Labels live in messages `amenities.*` (az/ru/en). */
export const STANDARD_AMENITY_CODES = [
  'safe',
  'air_conditioning',
  'refrigerator',
  'minibar',
  'wifi',
  'tv',
  'balcony',
  'hairdryer',
  'bathtub',
  'shower',
  'workspace',
  'sea_view',
  'mountain_view',
  'kettle',
  'iron',
  'accessible',
] as const;

export type StandardAmenityCode = (typeof STANDARD_AMENITY_CODES)[number];

const STANDARD = new Set<string>(STANDARD_AMENITY_CODES);

export type AmenitiesPayload = {
  flags: Partial<Record<StandardAmenityCode, boolean>>;
  custom: string[];
};

export const EMPTY_AMENITIES: AmenitiesPayload = { flags: {}, custom: [] };

const customTag = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((value) => !STANDARD.has(value), 'custom amenity uses a standard code');

export const amenitiesSchema = z
  .object({
    flags: z.record(z.string(), z.boolean()).optional(),
    custom: z.array(customTag).max(24).optional(),
  })
  .strict();

export const photoUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((value) => value.startsWith('/') || /^https?:\/\//i.test(value), 'photo must be http(s) or site-relative');

export const photosSchema = z.array(photoUrlSchema).max(12);

const descriptionSchema = z
  .string()
  .max(4000)
  .nullish()
  .transform((value) => {
    if (value === undefined) return undefined;
    const trimmed = value?.trim() ?? '';
    return trimmed ? trimmed : null;
  });

export const roomContentFields = {
  description: descriptionSchema,
  descriptionAz: descriptionSchema,
  descriptionRu: descriptionSchema,
  descriptionEn: descriptionSchema,
  amenities: amenitiesSchema.optional(),
  photos: photosSchema.optional(),
  buildingId: z.string().uuid().nullish(),
};

export function parseAmenities(raw: string | null | undefined): AmenitiesPayload {
  if (!raw?.trim()) return { flags: {}, custom: [] };
  try {
    const parsed = amenitiesSchema.parse(JSON.parse(raw));
    return normalizeAmenities(parsed);
  } catch {
    return { flags: {}, custom: [] };
  }
}

export function normalizeAmenities(input: z.infer<typeof amenitiesSchema> | AmenitiesPayload): AmenitiesPayload {
  const flags: AmenitiesPayload['flags'] = {};
  for (const [key, value] of Object.entries(input.flags ?? {})) {
    if (!STANDARD.has(key) || value !== true) continue;
    flags[key as StandardAmenityCode] = true;
  }
  const custom: string[] = [];
  const seen = new Set<string>();
  for (const tag of input.custom ?? []) {
    const next = tag.trim();
    if (!next || STANDARD.has(next) || seen.has(next.toLowerCase())) continue;
    seen.add(next.toLowerCase());
    custom.push(next);
    if (custom.length >= 24) break;
  }
  return { flags, custom };
}

export function stringifyAmenities(input: AmenitiesPayload): string {
  return JSON.stringify(normalizeAmenities(input));
}

export function parsePhotos(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return photosSchema.parse(parsed.filter((item) => typeof item === 'string'));
  } catch {
    return [];
  }
}

export function enabledAmenityCodes(payload: AmenitiesPayload): string[] {
  const standard = STANDARD_AMENITY_CODES.filter((code) => payload.flags[code] === true);
  return [...standard, ...payload.custom];
}

/** Room flags override the category. Custom tags are a union. */
export function mergeAmenities(typeAmenities: AmenitiesPayload, roomAmenities: AmenitiesPayload | null): AmenitiesPayload {
  if (!roomAmenities) return typeAmenities;
  return normalizeAmenities({
    flags: { ...typeAmenities.flags, ...roomAmenities.flags },
    custom: [...typeAmenities.custom, ...roomAmenities.custom],
  });
}

export function contentColumns(input: {
  description?: string | null;
  descriptionAz?: string | null;
  descriptionRu?: string | null;
  descriptionEn?: string | null;
  amenities?: AmenitiesPayload;
  photos?: string[];
  buildingId?: string | null;
}): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if (input.description !== undefined) data.description = input.description;
  if (input.descriptionAz !== undefined) data.descriptionAz = input.descriptionAz;
  if (input.descriptionRu !== undefined) data.descriptionRu = input.descriptionRu;
  if (input.descriptionEn !== undefined) data.descriptionEn = input.descriptionEn;
  if (input.buildingId !== undefined) data.buildingId = input.buildingId || null;
  if (input.amenities !== undefined) data.amenitiesJson = stringifyAmenities(input.amenities);
  if (input.photos !== undefined) data.photosJson = JSON.stringify(input.photos);
  return data;
}

export function pickLocalizedText(
  row: {
    description?: string | null;
    descriptionAz?: string | null;
    descriptionRu?: string | null;
    descriptionEn?: string | null;
  },
  locale: string | null | undefined,
): string {
  const lang = (locale ?? '').slice(0, 2).toLowerCase();
  const localized = lang === 'az' ? row.descriptionAz : lang === 'ru' ? row.descriptionRu : lang === 'en' ? row.descriptionEn : null;
  return localized?.trim() || row.description?.trim() || '';
}
