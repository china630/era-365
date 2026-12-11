/**
 * One person may be IN_HOUSE on only one stay at a time.
 * Overlapping nights conflict. A same-day turnover also conflicts while the
 * first stay is still IN_HOUSE (the guest has not left). CHECKED_OUT does not.
 * Duplicate profiles match via globalPersonId and via the same document label
 * the MDM blind index hashes (identifierBlindLabel). Hotel GuestDocument has
 * no blind_index column; equal labels are the same partition as that index.
 */

import { Prisma } from '@prisma/client';
import { isDepartedPartyRow } from '@/lib/party-departed-stamp';
import { hotelDateKey, staysOverlap } from '@/lib/hotel-calendar';
import { GUEST_FIN_DOC_TYPES, GUEST_PASSPORT_DOC_TYPES } from '@/lib/guest-list-identity';
import { identifierBlindLabel, type PersonIdentifierTypeKey } from '@era/satellite-kit/security/pii-labels';
import { assertTenantRawOrganizationId } from '@era/satellite-kit/tenancy';
import { requestOrganizationId } from '@/lib/request-organization';
import { paxHasRealName, reservationNamesIncomplete } from '@/lib/reservation-names';

export class GuestAlreadyInHouseError extends Error {
  readonly status = 409;
  readonly code = 'GUEST_ALREADY_IN_HOUSE';
  readonly reservation: string;
  readonly room: string;
  readonly from: string;
  readonly to: string;

  constructor(input: { reservation: string; room: string; from: string; to: string }) {
    super(
      `Guest is already in house on reservation ${input.reservation}, room ${input.room} (${input.from} – ${input.to})`,
    );
    this.name = 'GuestAlreadyInHouseError';
    this.reservation = input.reservation;
    this.room = input.room;
    this.from = input.from;
    this.to = input.to;
  }
}

type DocSlice = { docType: string; docNumber: string; nationality?: string | null };

export function identityDocumentKey(doc: DocSlice): string | null {
  const number = doc.docNumber?.trim() ?? '';
  if (number.length < 4) return null;
  const type = String(doc.docType ?? '').trim().toUpperCase();
  let kind: PersonIdentifierTypeKey | null = null;
  if (GUEST_PASSPORT_DOC_TYPES.has(type)) kind = 'PASSPORT';
  else if (GUEST_FIN_DOC_TYPES.has(type)) kind = 'AZ_FIN';
  if (!kind) return null;
  const country = (doc.nationality ?? '').trim().toUpperCase();
  return identifierBlindLabel(kind, country.length === 2 ? country : 'AZ', number);
}

/** True when the other stay still has this person in house over the new window. */
export function stayConflictsWithInHouse(input: {
  checkIn: Date;
  checkOut: Date;
  otherStatus: string;
  otherCheckIn: Date;
  otherCheckOut: Date;
}): boolean {
  if (input.otherStatus !== 'IN_HOUSE') return false;
  if (staysOverlap(input.checkIn, input.checkOut, input.otherCheckIn, input.otherCheckOut)) {
    return true;
  }
  const otherOut = hotelDateKey(input.otherCheckOut);
  const thisIn = hotelDateKey(input.checkIn);
  return otherOut === thisIn && hotelDateKey(input.otherCheckIn) < thisIn;
}

type PaxSlice = {
  guestId?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  departedAt?: Date | string | null;
  guestState?: string | null;
  passportNo?: string | null;
  idCardNo?: string | null;
};

function liveClaimedGuestIds(input: {
  guestId: string;
  guestFullName?: string | null;
  adults: number;
  pax: PaxSlice[];
}): string[] {
  const live = input.pax.filter((row) => !isDepartedPartyRow(row));
  return namedGuestIdsOnStayLocal({
    guestId: input.guestId,
    guestFullName: input.guestFullName,
    adults: input.adults,
    pax: live,
  });
}

function namedGuestIdsOnStayLocal(input: {
  guestId: string;
  guestFullName?: string | null;
  adults: number;
  pax: PaxSlice[];
}): string[] {
  const ids = new Set<string>();
  for (const row of input.pax) {
    if (row.guestId && paxHasRealName(row)) ids.add(row.guestId);
  }
  if (
    !reservationNamesIncomplete({
      guestFullName: input.guestFullName,
      adults: input.adults,
      pax: input.pax,
    })
  ) {
    ids.add(input.guestId);
  }
  return [...ids];
}

type GuestIdentityRow = {
  id: string;
  globalPersonId: string | null;
  documents: DocSlice[];
};

type ConflictStay = {
  id: string;
  status: string;
  guestId: string;
  resNo: string | null;
  voucherNo: string | null;
  adults: number;
  checkInDate: Date;
  checkOutDate: Date;
  guest: { fullName: string | null };
  room: { roomNumber: string | null } | null;
  paxGuests: PaxSlice[];
};

export type InHouseGuardDb = {
  $queryRaw: (query: Prisma.Sql) => Promise<unknown>;
  guest: {
    findMany: (args: {
      where: { id?: { in: string[] }; OR?: unknown[] };
      select: {
        id: true;
        globalPersonId: true;
        documents: { select: { docType: true; docNumber: true; nationality: true } };
      };
    }) => Promise<GuestIdentityRow[]>;
  };
  reservation: {
    findUnique: (args: {
      where: { id: string };
      select: {
        id: true;
        guestId: true;
        adults: true;
        guest: { select: { fullName: true } };
        paxGuests: {
          select: {
            guestId: true;
            firstName: true;
            lastName: true;
            departedAt: true;
            guestState: true;
            passportNo: true;
            idCardNo: true;
          };
        };
      };
    }) => Promise<{
      id: string;
      guestId: string;
      adults: number;
      guest: { fullName: string | null };
      paxGuests: PaxSlice[];
    } | null>;
    findMany: (args: {
      where: Record<string, unknown>;
      select: {
        id: true;
        status: true;
        guestId: true;
        resNo: true;
        voucherNo: true;
        adults: true;
        checkInDate: true;
        checkOutDate: true;
        guest: { select: { fullName: true } };
        room: { select: { roomNumber: true } };
        paxGuests: {
          select: {
            guestId: true;
            firstName: true;
            lastName: true;
            departedAt: true;
            guestState: true;
            passportNo: true;
            idCardNo: true;
          };
        };
      };
    }) => Promise<ConflictStay[]>;
  };
};

async function lockGuests(db: InHouseGuardDb, ids: string[]) {
  const sorted = [...new Set(ids.filter(Boolean))].sort();
  if (sorted.length === 0) return;
  const organizationId = assertTenantRawOrganizationId(requestOrganizationId());
  await db.$queryRaw(
    Prisma.sql`SELECT id FROM "Guest" WHERE "organizationId" = ${organizationId} AND id IN (${Prisma.join(sorted)}) FOR UPDATE`,
  );
}

function keysFromGuest(guest: GuestIdentityRow): string[] {
  const keys: string[] = [];
  for (const doc of guest.documents) {
    const key = identityDocumentKey(doc);
    if (key) keys.push(key);
  }
  return keys;
}

function partyDocKeys(pax: PaxSlice[]): string[] {
  const keys: string[] = [];
  for (const row of pax) {
    if (isDepartedPartyRow(row)) continue;
    const passport = identityDocumentKey({ docType: 'PASSPORT', docNumber: row.passportNo ?? '' });
    const fin = identityDocumentKey({ docType: 'ID_CARD', docNumber: row.idCardNo ?? '' });
    if (passport) keys.push(passport);
    if (fin) keys.push(fin);
  }
  return keys;
}

export async function assertGuestsNotDoubleInHouse(
  db: InHouseGuardDb,
  input: {
    reservationId?: string | null;
    checkIn: Date;
    checkOut: Date;
    /** Live guest profiles being checked in. Loaded from the stay when omitted. */
    guestIds?: string[];
    /** Party document numbers for profiles that are not linked yet. */
    party?: PaxSlice[];
    lock?: boolean;
  },
): Promise<void> {
  let guestIds = [...new Set((input.guestIds ?? []).filter(Boolean))];
  let party = input.party ?? [];
  if (input.reservationId && guestIds.length === 0) {
    const stay = await db.reservation.findUnique({
      where: { id: input.reservationId },
      select: {
        id: true,
        guestId: true,
        adults: true,
        guest: { select: { fullName: true } },
        paxGuests: {
          select: {
            guestId: true,
            firstName: true,
            lastName: true,
            departedAt: true,
            guestState: true,
            passportNo: true,
            idCardNo: true,
          },
        },
      },
    });
    if (stay) {
      party = stay.paxGuests;
      guestIds = liveClaimedGuestIds({
        guestId: stay.guestId,
        guestFullName: stay.guest.fullName,
        adults: stay.adults,
        pax: stay.paxGuests,
      });
    }
  }
  if (guestIds.length === 0 && partyDocKeys(party).length === 0) return;

  if (input.lock) await lockGuests(db, guestIds);

  const seeds = guestIds.length
    ? await db.guest.findMany({
        where: { id: { in: guestIds } },
        select: {
          id: true,
          globalPersonId: true,
          documents: { select: { docType: true, docNumber: true, nationality: true } },
        },
      })
    : [];

  const personIds = [...new Set(seeds.map((g) => g.globalPersonId?.trim()).filter(Boolean))] as string[];
  const docKeys = new Set<string>([...seeds.flatMap(keysFromGuest), ...partyDocKeys(party)]);
  const rawNumbers = new Set<string>();
  for (const guest of seeds) {
    for (const doc of guest.documents) {
      const trimmed = doc.docNumber?.trim();
      if (trimmed) rawNumbers.add(trimmed);
    }
  }
  for (const row of party) {
    if (row.passportNo?.trim()) rawNumbers.add(row.passportNo.trim());
    if (row.idCardNo?.trim()) rawNumbers.add(row.idCardNo.trim());
  }

  const or: unknown[] = [];
  if (personIds.length) or.push({ globalPersonId: { in: personIds } });
  for (const number of rawNumbers) {
    or.push({ documents: { some: { docNumber: { equals: number, mode: 'insensitive' } } } });
  }
  const related = or.length
    ? await db.guest.findMany({
        where: { OR: or },
        select: {
          id: true,
          globalPersonId: true,
          documents: { select: { docType: true, docNumber: true, nationality: true } },
        },
      })
    : [];

  const identityIds = new Set<string>(guestIds);
  for (const guest of related) {
    const samePerson = guest.globalPersonId && personIds.includes(guest.globalPersonId);
    const sameDoc = keysFromGuest(guest).some((key) => docKeys.has(key));
    if (samePerson || sameDoc) identityIds.add(guest.id);
  }

  if (input.lock) await lockGuests(db, [...identityIds]);

  if (identityIds.size === 0 && docKeys.size === 0) return;

  const others = await db.reservation.findMany({
    where: {
      ...(input.reservationId ? { id: { not: input.reservationId } } : {}),
      status: 'IN_HOUSE',
      OR: [
        { guestId: { in: [...identityIds] } },
        {
          paxGuests: {
            some: {
              guestId: { in: [...identityIds] },
              departedAt: null,
            },
          },
        },
      ],
    },
    select: {
      id: true,
      status: true,
      guestId: true,
      resNo: true,
      voucherNo: true,
      adults: true,
      checkInDate: true,
      checkOutDate: true,
      guest: { select: { fullName: true } },
      room: { select: { roomNumber: true } },
      paxGuests: {
        select: {
          guestId: true,
          firstName: true,
          lastName: true,
          departedAt: true,
          guestState: true,
          passportNo: true,
          idCardNo: true,
        },
      },
    },
  });

  for (const other of others) {
    if (
      !stayConflictsWithInHouse({
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        otherStatus: other.status,
        otherCheckIn: other.checkInDate,
        otherCheckOut: other.checkOutDate,
      })
    ) {
      continue;
    }
    const live = new Set(
      liveClaimedGuestIds({
        guestId: other.guestId,
        guestFullName: other.guest.fullName,
        adults: other.adults,
        pax: other.paxGuests,
      }),
    );
    const hit = [...identityIds].some((id) => live.has(id));
    if (!hit) continue;
    const reservation = other.resNo?.trim() || other.voucherNo?.trim() || other.id.slice(0, 8);
    throw new GuestAlreadyInHouseError({
      reservation,
      room: other.room?.roomNumber?.trim() || 'TBA',
      from: hotelDateKey(other.checkInDate),
      to: hotelDateKey(other.checkOutDate),
    });
  }
}
