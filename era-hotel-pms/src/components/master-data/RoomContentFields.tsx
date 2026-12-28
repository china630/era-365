'use client';

import { useTranslations } from 'next-intl';
import { STANDARD_AMENITY_CODES } from '@/lib/hotel-amenities';
import { Field, FieldSelect, MODAL_CHECKBOX_CLASS, MODAL_TEXTAREA_CLASS } from '@era/satellite-kit/ui';

export type RoomContentValue = {
  description: string;
  descriptionAz: string;
  descriptionRu: string;
  descriptionEn: string;
  photosText: string;
  flags: Record<string, boolean>;
  customText: string;
  buildingId: string;
};

export const EMPTY_ROOM_CONTENT: RoomContentValue = {
  description: '',
  descriptionAz: '',
  descriptionRu: '',
  descriptionEn: '',
  photosText: '',
  flags: {},
  customText: '',
  buildingId: '',
};

type ContentRow = {
  description?: string | null;
  descriptionAz?: string | null;
  descriptionRu?: string | null;
  descriptionEn?: string | null;
  photos?: string[];
  amenities?: { flags?: Record<string, boolean>; custom?: string[] };
  buildingId?: string | null;
};

export function roomContentFromRow(row: ContentRow | null | undefined): RoomContentValue {
  if (!row) return { ...EMPTY_ROOM_CONTENT, flags: {} };
  return {
    description: row.description ?? '',
    descriptionAz: row.descriptionAz ?? '',
    descriptionRu: row.descriptionRu ?? '',
    descriptionEn: row.descriptionEn ?? '',
    photosText: (row.photos ?? []).join('\n'),
    flags: { ...(row.amenities?.flags ?? {}) },
    customText: (row.amenities?.custom ?? []).join(', '),
    buildingId: row.buildingId ?? '',
  };
}

export function roomContentToBody(value: RoomContentValue) {
  const photos = value.photosText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const custom = value.customText
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
  const flags: Record<string, boolean> = {};
  for (const code of STANDARD_AMENITY_CODES) {
    if (value.flags[code]) flags[code] = true;
  }
  return {
    description: value.description.trim() || null,
    descriptionAz: value.descriptionAz.trim() || null,
    descriptionRu: value.descriptionRu.trim() || null,
    descriptionEn: value.descriptionEn.trim() || null,
    photos,
    amenities: { flags, custom },
    buildingId: value.buildingId || null,
  };
}

export function RoomContentFields({
  value,
  onChange,
  buildings,
}: {
  value: RoomContentValue;
  onChange: (next: RoomContentValue) => void;
  buildings: Array<{ id: string; code: string; name: string }>;
}) {
  const t = useTranslations('roomContent');
  const ta = useTranslations('amenities');
  return (
    <div className="space-y-3">
      <FieldSelect
        label={t('building')}
        preset="selectWide"
        value={value.buildingId}
        onChange={(e) => onChange({ ...value, buildingId: e.target.value })}
      >
        <option value="">{t('noBuilding')}</option>
        {buildings.map((building) => (
          <option key={building.id} value={building.id}>
            {building.code} — {building.name}
          </option>
        ))}
      </FieldSelect>
      <Field
        label={t('description')}
        preset="longText"
        value={value.description}
        onChange={(e) => onChange({ ...value, description: e.target.value })}
      />
      <Field
        label={t('descriptionAz')}
        preset="longText"
        value={value.descriptionAz}
        onChange={(e) => onChange({ ...value, descriptionAz: e.target.value })}
      />
      <Field
        label={t('descriptionRu')}
        preset="longText"
        value={value.descriptionRu}
        onChange={(e) => onChange({ ...value, descriptionRu: e.target.value })}
      />
      <Field
        label={t('descriptionEn')}
        preset="longText"
        value={value.descriptionEn}
        onChange={(e) => onChange({ ...value, descriptionEn: e.target.value })}
      />
      <label className="block text-[0.8125rem] text-[#34495E]">
        <span className="mb-1 block font-medium">{t('photos')}</span>
        <textarea
          className={MODAL_TEXTAREA_CLASS}
          value={value.photosText}
          onChange={(e) => onChange({ ...value, photosText: e.target.value })}
          placeholder={t('photosHint')}
        />
      </label>
      <fieldset className="space-y-1">
        <legend className="text-[0.8125rem] font-medium text-[#34495E]">{t('amenities')}</legend>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {STANDARD_AMENITY_CODES.map((code) => (
            <label key={code} className="flex items-center gap-2 text-[0.8125rem]">
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={value.flags[code] === true}
                onChange={(e) => onChange({ ...value, flags: { ...value.flags, [code]: e.target.checked } })}
              />
              {ta(code)}
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        label={t('customAmenities')}
        preset="longText"
        value={value.customText}
        onChange={(e) => onChange({ ...value, customText: e.target.value })}
        placeholder={t('customHint')}
      />
    </div>
  );
}
