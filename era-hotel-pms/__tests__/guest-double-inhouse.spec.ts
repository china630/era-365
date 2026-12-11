import { enterSatelliteTenant, resetSatelliteTenantAlsForTests } from '@era/satellite-kit';
import { identifierBlindLabel } from '@era/satellite-kit/security/pii-labels';
import {
  GuestAlreadyInHouseError,
  assertGuestsNotDoubleInHouse,
  identityDocumentKey,
  stayConflictsWithInHouse,
  type InHouseGuardDb,
} from '@/lib/services/guest-double-inhouse';

const inDay = new Date('2026-12-20T10:00:00.000Z');
const outDay = new Date('2026-12-24T08:00:00.000Z');
const overlapOut = new Date('2026-12-28T08:00:00.000Z');
const turnoverOut = new Date('2026-12-20T08:00:00.000Z');

type Guest = {
  id: string;
  globalPersonId: string | null;
  documents: Array<{ docType: string; docNumber: string; nationality?: string | null }>;
};

function stay(partial: Record<string, unknown> = {}) {
  return {
    id: 'stay-new',
    guestId: 'g1',
    adults: 1,
    guest: { fullName: 'Ali Mammadov' },
    paxGuests: [{ guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov', departedAt: null }],
    ...partial,
  };
}

function other(partial: Record<string, unknown> = {}) {
  return {
    id: 'stay-old',
    status: 'IN_HOUSE',
    guestId: 'g1',
    resNo: 'R-709',
    voucherNo: null,
    adults: 1,
    checkInDate: inDay,
    checkOutDate: overlapOut,
    guest: { fullName: 'Ali Mammadov' },
    room: { roomNumber: '709' },
    groupId: 'grp-1',
    paxGuests: [{ guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov', departedAt: null }],
    ...partial,
  };
}

function db(input: { guests: Guest[]; stay: ReturnType<typeof stay> | null; others: Array<ReturnType<typeof other>> }): InHouseGuardDb {
  return {
    $queryRaw: jest.fn().mockResolvedValue([]),
    guest: {
      findMany: jest.fn(async (args: { where?: { id?: { in?: string[] } } }) => {
        const ids = args.where?.id?.in;
        if (ids) return input.guests.filter((g) => ids.includes(g.id));
        return input.guests;
      }),
    },
    reservation: {
      findUnique: jest.fn(async () => input.stay),
      findMany: jest.fn(async () => input.others),
    },
  } as unknown as InHouseGuardDb;
}

describe('guest double in-house', () => {
  beforeEach(() => {
    enterSatelliteTenant({ organizationId: 'org-lock-test' });
  });
  afterEach(() => {
    resetSatelliteTenantAlsForTests();
  });

  it('passport label matches the MDM blind-index preimage', () => {
    expect(identityDocumentKey({ docType: 'PASSPORT', docNumber: 'ab 1234', nationality: 'AZ' })).toBe(
      identifierBlindLabel('PASSPORT', 'AZ', 'ab 1234'),
    );
    expect(identityDocumentKey({ docType: 'NOTE', docNumber: 'ab 1234' })).toBeNull();
  });

  it('blocks overlapping IN_HOUSE nights and same-day turnover that is still in house', () => {
    expect(
      stayConflictsWithInHouse({
        checkIn: inDay,
        checkOut: overlapOut,
        otherStatus: 'IN_HOUSE',
        otherCheckIn: inDay,
        otherCheckOut: overlapOut,
      }),
    ).toBe(true);
    expect(
      stayConflictsWithInHouse({
        checkIn: turnoverOut,
        checkOut: overlapOut,
        otherStatus: 'IN_HOUSE',
        otherCheckIn: new Date('2026-12-18T10:00:00.000Z'),
        otherCheckOut: turnoverOut,
      }),
    ).toBe(true);
    expect(
      stayConflictsWithInHouse({
        checkIn: turnoverOut,
        checkOut: overlapOut,
        otherStatus: 'CHECKED_OUT',
        otherCheckIn: new Date('2026-12-18T10:00:00.000Z'),
        otherCheckOut: turnoverOut,
      }),
    ).toBe(false);
  });

  it('refuses check-in when the same profile is already in house on overlapping dates', async () => {
    const guard = db({
      guests: [{ id: 'g1', globalPersonId: null, documents: [] }],
      stay: stay(),
      others: [other()],
    });
    await expect(
      assertGuestsNotDoubleInHouse(guard, {
        reservationId: 'stay-new',
        checkIn: inDay,
        checkOut: outDay,
        lock: true,
      }),
    ).rejects.toBeInstanceOf(GuestAlreadyInHouseError);
    await expect(
      assertGuestsNotDoubleInHouse(guard, {
        reservationId: 'stay-new',
        checkIn: inDay,
        checkOut: outDay,
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'GUEST_ALREADY_IN_HOUSE',
      reservation: 'R-709',
      room: '709',
    });
  });

  it('allows a same-day arrival when the first stay is already checked out', async () => {
    const guard = db({
      guests: [{ id: 'g1', globalPersonId: null, documents: [] }],
      stay: stay(),
      others: [
        other({
          status: 'CHECKED_OUT',
          checkInDate: new Date('2026-12-18T10:00:00.000Z'),
          checkOutDate: turnoverOut,
        }),
      ],
    });
    await expect(
      assertGuestsNotDoubleInHouse(guard, {
        reservationId: 'stay-new',
        checkIn: new Date('2026-12-20T10:00:00.000Z'),
        checkOut: overlapOut,
      }),
    ).resolves.toBeUndefined();
  });

  it('blocks a companion who is already in house on another stay', async () => {
    const guard = db({
      guests: [
        { id: 'g-main', globalPersonId: null, documents: [] },
        { id: 'g-companion', globalPersonId: null, documents: [] },
      ],
      stay: stay({
        guestId: 'g-main',
        adults: 2,
        paxGuests: [
          { guestId: 'g-main', firstName: 'Ali', lastName: 'Mammadov', departedAt: null },
          { guestId: 'g-companion', firstName: 'Leyla', lastName: 'Aliyeva', departedAt: null },
        ],
      }),
      others: [
        other({
          guestId: 'g-other',
          paxGuests: [
            { guestId: 'g-other', firstName: 'Veli', lastName: 'Veliyev', departedAt: null },
            { guestId: 'g-companion', firstName: 'Leyla', lastName: 'Aliyeva', departedAt: null },
          ],
          guest: { fullName: 'Veli Veliyev' },
          adults: 2,
        }),
      ],
    });
    await expect(
      assertGuestsNotDoubleInHouse(guard, {
        reservationId: 'stay-new',
        checkIn: inDay,
        checkOut: outDay,
        guestIds: ['g-main', 'g-companion'],
      }),
    ).rejects.toMatchObject({ code: 'GUEST_ALREADY_IN_HOUSE', room: '709' });
  });

  it('blocks the second room of a group when the guest is already in house', async () => {
    const guard = db({
      guests: [{ id: 'g1', globalPersonId: 'person-1', documents: [] }],
      stay: stay(),
      others: [other({ groupId: 'grp-1', resNo: 'G-2' })],
    });
    await expect(
      assertGuestsNotDoubleInHouse(guard, {
        reservationId: 'stay-new',
        checkIn: inDay,
        checkOut: outDay,
        guestIds: ['g1'],
      }),
    ).rejects.toMatchObject({ reservation: 'G-2', room: '709' });
  });

  it('treats a duplicate profile with the same passport as the same guest', async () => {
    const passport = { docType: 'PASSPORT', docNumber: 'AB 1234', nationality: 'AZ' };
    const guard = db({
      guests: [
        { id: 'g-copy', globalPersonId: null, documents: [passport] },
        { id: 'g-original', globalPersonId: null, documents: [{ ...passport, docNumber: 'ab1234' }] },
      ],
      stay: stay({
        guestId: 'g-copy',
        paxGuests: [{ guestId: 'g-copy', firstName: 'Ali', lastName: 'Mammadov', departedAt: null }],
      }),
      others: [
        other({
          guestId: 'g-original',
          paxGuests: [{ guestId: 'g-original', firstName: 'Ali', lastName: 'Mammadov', departedAt: null }],
        }),
      ],
    });
    await expect(
      assertGuestsNotDoubleInHouse(guard, {
        reservationId: 'stay-new',
        checkIn: inDay,
        checkOut: outDay,
        guestIds: ['g-copy'],
      }),
    ).rejects.toMatchObject({ code: 'GUEST_ALREADY_IN_HOUSE' });
  });

  it('ignores a departed companion on the other stay', async () => {
    const guard = db({
      guests: [{ id: 'g-companion', globalPersonId: null, documents: [] }],
      stay: stay({ guestId: 'g-companion' }),
      others: [
        other({
          guestId: 'g-other',
          adults: 1,
          guest: { fullName: 'Veli Veliyev' },
          paxGuests: [
            { guestId: 'g-other', firstName: 'Veli', lastName: 'Veliyev', departedAt: null },
            {
              guestId: 'g-companion',
              firstName: 'Leyla',
              lastName: 'Aliyeva',
              departedAt: new Date('2026-12-21T08:00:00.000Z'),
            },
          ],
        }),
      ],
    });
    await expect(
      assertGuestsNotDoubleInHouse(guard, {
        reservationId: 'stay-new',
        checkIn: inDay,
        checkOut: outDay,
        guestIds: ['g-companion'],
      }),
    ).resolves.toBeUndefined();
  });
});
