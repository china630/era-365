import fs from 'node:fs';
import path from 'node:path';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    reservation: { findMany: jest.fn() },
    transferOrder: { findMany: jest.fn() },
  },
}));

import { prisma } from '@/lib/prisma';
import { listReservations } from '@/lib/services/reservation.service';
import { listTransferOrders } from '@/lib/services/transfer.service';
import { filterCatalogOptions } from '../../packages/satellite-kit/src/ui/catalog-options';
import {
  appendManifestStay,
  compareTransferPickerStays,
  removeManifestGuest,
  reservationPartyGuestWhere,
  transferOrderGuestWhere,
  transferPickerTextWhere,
  transferStayOption,
} from '@/lib/transfer-stay-picker';

const db = prisma as unknown as {
  reservation: { findMany: jest.Mock };
  transferOrder: { findMany: jest.Mock };
};

function futureStay(index: number) {
  return {
    id: `future-${index}`,
    status: index % 2 === 0 ? 'CONFIRMED' : 'OPTION',
    checkInDate: new Date(`2026-12-${String((index % 27) + 1).padStart(2, '0')}T12:00:00.000Z`),
    guest: { id: `g-${index}`, fullName: `Future Guest ${index}` },
    room: { roomNumber: String(1000 + index) },
    paxGuests: [],
  };
}

const inHouse = {
  id: 'stay-903',
  status: 'IN_HOUSE',
  checkInDate: new Date('2025-11-29T12:00:00.000Z'),
  guest: { id: 'guest-anton', fullName: 'Anton Taku' },
  room: { roomNumber: '903' },
  paxGuests: [
    {
      id: 'pax-1',
      guestId: 'guest-anton',
      firstName: 'Anton',
      lastName: 'Taku',
      departedAt: null,
      isPrimary: true,
      guest: { id: 'guest-anton', fullName: 'Anton Taku' },
    },
    {
      id: 'pax-2',
      guestId: 'guest-ekaterina',
      firstName: 'Ekaterina',
      lastName: 'Bukatar',
      departedAt: null,
      isPrimary: false,
      guest: { id: 'guest-ekaterina', fullName: 'Ekaterina Bukatar' },
    },
  ],
};

describe('transfer stay picker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('puts an early IN_HOUSE stay ahead of a check-in-desc window of future bookings and finds it by room and party name', async () => {
    const future = Array.from({ length: 120 }, (_, index) => futureStay(index));
    db.reservation.findMany.mockResolvedValue([...future, inHouse]);

    const rows = await listReservations(['CONFIRMED', 'OPTION', 'IN_HOUSE'], undefined, {
      transferPicker: true,
      includeParty: true,
    });

    expect(db.reservation.findMany).toHaveBeenCalledTimes(1);
    expect(db.reservation.findMany.mock.calls[0][0].take).toBeUndefined();
    expect(db.reservation.findMany.mock.calls[0][0].orderBy).toEqual({ checkInDate: 'asc' });

    const legacyWindow = [...future, inHouse]
      .sort((a, b) => +new Date(b.checkInDate) - +new Date(a.checkInDate))
      .slice(0, 50);
    expect(legacyWindow.some((row) => row.id === 'stay-903')).toBe(false);

    expect(rows[0]).toMatchObject({ id: 'stay-903', status: 'IN_HOUSE' });
    expect(rows.slice(1).every((row) => row.status !== 'IN_HOUSE')).toBe(true);
    const ranked = [...rows].sort(compareTransferPickerStays);
    expect(ranked.map((row) => row.id)).toEqual(rows.map((row) => row.id));

    const options = rows.map((row) => transferStayOption(row));
    expect(options[0]?.label).toContain('Anton Taku');
    expect(options[0]?.label).toContain('Ekaterina Bukatar');
    expect(options[0]?.label).toContain('903');
    for (const query of ['903', 'Anton', 'Ekaterina Bukatar']) {
      const found = filterCatalogOptions(options, query, 50);
      expect(found.map((row) => row.value)).toContain('stay-903');
    }
  });

  it('matches ?guestId= against the primary guest and every ReservationGuest', async () => {
    db.reservation.findMany.mockResolvedValue([inHouse]);
    await listReservations(undefined, 'guest-ekaterina', false);
    expect(db.reservation.findMany.mock.calls[0][0].where.AND).toEqual([
      reservationPartyGuestWhere('guest-ekaterina'),
    ]);
    expect(reservationPartyGuestWhere('guest-ekaterina')).toEqual({
      OR: [
        { guestId: 'guest-ekaterina' },
        { paxGuests: { some: { guestId: 'guest-ekaterina' } } },
      ],
    });

    const text = transferPickerTextWhere('Ekaterina Bukatar');
    expect(JSON.stringify(text)).toContain('Ekaterina');
    expect(JSON.stringify(text)).toContain('Bukatar');
    expect(JSON.stringify(text)).toContain('paxGuests');

    db.transferOrder.findMany.mockResolvedValue([]);
    await listTransferOrders({ guestId: 'guest-ekaterina' });
    expect(db.transferOrder.findMany.mock.calls[0][0].where.AND).toEqual([
      transferOrderGuestWhere('guest-ekaterina'),
    ]);
    expect(transferOrderGuestWhere('guest-ekaterina').passengers.some.OR).toEqual(
      expect.arrayContaining([
        { guestId: 'guest-ekaterina' },
        { reservationGuest: { guestId: 'guest-ekaterina' } },
        { reservation: { guestId: 'guest-ekaterina' } },
        { reservation: { paxGuests: { some: { guestId: 'guest-ekaterina' } } } },
      ]),
    );
  });

  it('adds several stays through one picker and drops a guest without a second field', () => {
    const anton = {
      reservationId: 'stay-903',
      guests: [
        { name: 'Anton Taku', selected: true, guestId: 'guest-anton' },
        { name: 'Ekaterina Bukatar', selected: true, guestId: 'guest-ekaterina' },
      ],
    };
    const other = {
      reservationId: 'stay-404',
      guests: [{ name: 'Other Guest', selected: true, guestId: 'guest-other' }],
    };
    const once = appendManifestStay([], anton);
    const twice = appendManifestStay(once, other);
    const again = appendManifestStay(twice, anton);
    expect(twice.map((stay) => stay.reservationId)).toEqual(['stay-903', 'stay-404']);
    expect(again).toHaveLength(2);
    expect(again[0]?.guests.every((guest) => guest.selected)).toBe(true);

    const withoutEkaterina = removeManifestGuest(again, 'stay-903', 1);
    expect(withoutEkaterina[0]?.guests.map((guest) => guest.name)).toEqual([
      'Anton Taku',
      'Ekaterina Bukatar',
    ]);
    expect(withoutEkaterina[0]?.guests[1]?.selected).toBe(false);
    const restored = appendManifestStay(withoutEkaterina, anton);
    expect(restored[0]?.guests.every((guest) => guest.selected)).toBe(true);
  });

  it('keeps a single guest picker and sized remove icons in the transfer form', () => {
    const page = fs.readFileSync(path.join(__dirname, '../app/transfers/page.tsx'), 'utf8');
    const form = page.slice(page.indexOf('id={bookFormId}'), page.indexOf('id={cancelFormId}'));
    expect(form.match(/label=\{t\('guestStay'\)\}/g)).toHaveLength(1);
    expect(form).not.toContain("t('addStay')");
    expect(form).not.toContain("t('addSelectedStay')");
    expect(form).not.toContain('type="checkbox"');
    expect(form).not.toContain('FORM_INPUT_CLASS');
    expect(form).toContain('appendStay');
    expect(form).toContain('maxResults={1000}');
    expect(page).toContain("transferPicker: '1'");

    const list = fs.readFileSync(
      path.join(__dirname, '../src/components/transfers/TransferSelectedGuests.tsx'),
      'utf8',
    );
    expect(list).toContain('className="h-4 w-4"');
    expect(list).not.toMatch(/<svg[\s>]/);
    expect(list).not.toContain('type="checkbox"');
    expect(list).not.toContain('FORM_INPUT_CLASS');
    expect(list).toContain('row.room');
    expect(list).toContain('row.status');
    expect(list).toContain('removeLabel');
  });
});
