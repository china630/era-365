import { gapsForStay, toYmd } from '@/lib/guest-stay-requirements';

/** Hotel wall time. A browser zone must not shift the civil stay. */
export function mergeHotelDateTime(date: string, time: string): string | undefined {
  if (!date) return undefined;
  const clock = /^\d{2}:\d{2}$/.test(time) ? time : '14:00';
  return `${date}T${clock}:00+04:00`;
}

export function cardFormFingerprint(input: {
  checkIn: string;
  checkOut: string;
  checkInTime: string;
  checkOutTime: string;
  voucherNo: string;
  adults: string;
  notes: Record<string, string>;
  pax: Array<{
    id?: string;
    guestId?: string | null;
    firstName?: string;
    lastName?: string;
    middleName?: string;
    birthDate?: string;
    sex?: string;
    nationality?: string;
    idCardNo?: string;
    passportNo?: string;
    medicalPackageCode?: string | null;
    departedAt?: string | null;
  }>;
}): string {
  return JSON.stringify({
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    checkInTime: input.checkInTime,
    checkOutTime: input.checkOutTime,
    voucherNo: input.voucherNo,
    adults: input.adults,
    notes: input.notes,
    pax: input.pax.map((row) => ({
      id: row.id ?? '',
      guestId: row.guestId ?? '',
      firstName: row.firstName ?? '',
      lastName: row.lastName ?? '',
      middleName: row.middleName ?? '',
      birthDate: row.birthDate ?? '',
      sex: row.sex ?? '',
      nationality: row.nationality ?? '',
      idCardNo: row.idCardNo ?? '',
      passportNo: row.passportNo ?? '',
      medicalPackageCode: row.medicalPackageCode ?? '',
      departedAt: row.departedAt ?? '',
    })),
  });
}

export function checkInNeedsSave(dirty: boolean): boolean {
  return dirty;
}

/** A failed check-in must not reload the card over unsaved guest fields. */
export function checkInErrorShouldReload(code: string | undefined): boolean {
  return code !== 'GUEST_CHECK_IN_INCOMPLETE';
}

export function choiceForSaveRetry<T>(explicit: T | undefined, remembered: T | undefined): T | undefined {
  return explicit !== undefined ? explicit : remembered;
}

export function commercialAmendSaveArgs(input: {
  mode: 'NEXT_NIGHTS' | 'MOVE_POSTED';
  reason: string;
}):
  | { ok: false; reason: 'MOVE_REASON' }
  | {
      ok: true;
      commercialAmendMode: 'NEXT_NIGHTS' | 'MOVE_POSTED';
      commercialAmendReason?: string;
    } {
  if (input.mode === 'MOVE_POSTED' && !input.reason.trim()) return { ok: false, reason: 'MOVE_REASON' };
  const reason = input.reason.trim();
  return {
    ok: true,
    commercialAmendMode: input.mode,
    commercialAmendReason: reason || undefined,
  };
}

/** Commercial confirm adds the mode onto the full card body. It does not replace it. */
export function mergeCommercialAmend<T extends Record<string, unknown>>(
  fullBody: T,
  amend?: { commercialAmendMode: 'NEXT_NIGHTS' | 'MOVE_POSTED'; commercialAmendReason?: string },
): T {
  if (!amend) return fullBody;
  return { ...fullBody, ...amend };
}

type OverlapPax = {
  guestId?: string | null;
  firstName?: string;
  lastName?: string;
};

/** Saved stay: POST the form party. Create: GET the booker and dates. */
export function guestOverlapRequest(input: {
  reservationId: string | null;
  guestId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  guestFullName?: string | null;
  pax: OverlapPax[];
}): { url: string; method: 'GET' | 'POST'; body?: string } | null {
  if (input.reservationId) {
    return {
      url: `/api/reservations/${input.reservationId}/guest-overlaps`,
      method: 'POST',
      body: JSON.stringify({
        guestId: input.guestId || null,
        guestFullName: input.guestFullName ?? null,
        adults: input.adults,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        pax: input.pax.map((row) => ({
          guestId: row.guestId || null,
          firstName: row.firstName || null,
          lastName: row.lastName || null,
        })),
      }),
    };
  }
  if (input.guestId && input.checkIn && input.checkOut) {
    return {
      url: `/api/reservations/guest-overlaps?guestId=${encodeURIComponent(input.guestId)}&checkIn=${encodeURIComponent(input.checkIn)}&checkOut=${encodeURIComponent(input.checkOut)}`,
      method: 'GET',
    };
  }
  return null;
}

export type PartyGapProfile = {
  sex?: string | null;
  nationality?: string | null;
  phone?: string | null;
  birthDate?: string | Date | null;
  documents?: Array<{ docType?: string | null; docNumber?: string | null }>;
  contacts?: Array<{ kind?: string | null; value?: string | null }>;
} | null;

/** Same gaps as the check-in service: birth date and phone from the row or the linked profile. */
export function partyPersonGaps(
  row: {
    id?: string;
    firstName: string;
    lastName: string;
    sex?: string;
    nationality: string;
    birthDate: string;
    age: string;
    idCardNo: string;
    passportNo: string;
    guestId?: string;
    departedAt?: string | null;
  },
  profile: PartyGapProfile,
  today: string,
): string[] {
  if (row.departedAt) return [];
  if (!(row.firstName.trim() || row.lastName.trim())) return [];
  const name = [row.firstName, row.lastName].filter((part) => part.trim()).join(' ');
  const profileBirth = profile?.birthDate ? toYmd(profile.birthDate) : '';
  const rowBirth = row.birthDate.trim();
  const guestId = row.guestId || row.id || 'pax-row';
  const documents = (profile?.documents ?? []).map((doc) => ({
    docType: String(doc.docType ?? ''),
    docNumber: String(doc.docNumber ?? ''),
  }));
  const contacts = (profile?.contacts ?? []).map((contact) => ({
    kind: String(contact.kind ?? ''),
    value: String(contact.value ?? ''),
  }));
  const linked = profile
    ? {
        id: guestId,
        fullName: name,
        firstName: row.firstName || null,
        lastName: row.lastName || null,
        sex: profile.sex ?? null,
        nationality: profile.nationality ?? null,
        birthDate: profileBirth ? new Date(`${profileBirth}T00:00:00.000Z`) : null,
        phone: profile.phone ?? null,
        documents,
        contacts,
      }
    : null;
  const found = gapsForStay(
    {
      guest: {
        id: guestId,
        fullName: name,
        firstName: row.firstName || null,
        lastName: row.lastName || null,
        sex: row.sex?.trim() || profile?.sex || null,
        nationality: row.nationality.trim() || profile?.nationality || null,
        birthDate: (rowBirth || profileBirth)
          ? new Date(`${(rowBirth || profileBirth)}T00:00:00.000Z`)
          : null,
        phone: profile?.phone ?? null,
        documents,
        contacts,
      },
      paxGuests: [
        {
          id: row.id || 'pax',
          guestId: row.guestId || null,
          firstName: row.firstName || null,
          lastName: row.lastName || null,
          sex: row.sex || null,
          nationality: row.nationality || null,
          birthDate: rowBirth ? new Date(`${rowBirth}T00:00:00.000Z`) : null,
          age: row.age.trim() ? Number(row.age) : null,
          idCardNo: row.idCardNo || null,
          passportNo: row.passportNo || null,
          departedAt: null,
          guest: linked,
        },
      ],
    },
    today,
  );
  return found[0]?.gaps ?? [];
}
