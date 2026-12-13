import {
  cardFormFingerprint,
  checkInErrorShouldReload,
  checkInNeedsSave,
  choiceForSaveRetry,
  commercialAmendSaveArgs,
  guestOverlapRequest,
  mergeCommercialAmend,
  mergeHotelDateTime,
  partyPersonGaps,
} from '@/components/reservation-card/card-save-flow';

const row = {
  id: 'pax-1',
  firstName: 'Ali',
  lastName: 'Mammadov',
  sex: 'M',
  nationality: 'AZ',
  birthDate: '',
  age: '',
  idCardNo: 'FIN1',
  passportNo: '',
  guestId: 'g1',
};

describe('reservation card save helpers', () => {
  it('builds a hotel offset datetime instead of the browser zone', () => {
    expect(mergeHotelDateTime('2026-12-10', '14:00')).toBe('2026-12-10T14:00:00+04:00');
    expect(new Date(mergeHotelDateTime('2026-12-10', '14:00')!).toISOString()).toBe(
      '2026-12-10T10:00:00.000Z',
    );
  });

  it('treats a typed guest name as dirty and a failed check-in as not a reload', () => {
    const base = cardFormFingerprint({
      checkIn: '2026-12-10',
      checkOut: '2026-12-12',
      checkInTime: '14:00',
      checkOutTime: '12:00',
      voucherNo: '',
      adults: '1',
      notes: { GENERAL: '' },
      pax: [{ firstName: 'Ali', lastName: '' }],
    });
    const edited = cardFormFingerprint({
      checkIn: '2026-12-10',
      checkOut: '2026-12-12',
      checkInTime: '14:00',
      checkOutTime: '12:00',
      voucherNo: '',
      adults: '1',
      notes: { GENERAL: '' },
      pax: [{ firstName: 'Ali', lastName: 'Mammadov' }],
    });
    expect(edited).not.toBe(base);
    expect(checkInNeedsSave(edited !== base)).toBe(true);
    expect(checkInErrorShouldReload('GUEST_CHECK_IN_INCOMPLETE')).toBe(false);
    expect(checkInErrorShouldReload('ROOM_DIRTY')).toBe(true);
  });

  it('keeps the room-move choice when the transfer modal retries save', () => {
    const choice = { reason: 'GUEST_REFUSED' as const, settlement: 'HOTEL' as const };
    expect(choiceForSaveRetry(undefined, choice)).toEqual(choice);
    expect(choiceForSaveRetry({ reason: 'HOTEL' as const }, choice)?.reason).toBe('HOTEL');
  });

  it('adds commercial amend mode onto the full card body', () => {
    const full = {
      checkInDate: '2026-12-10T14:00:00+04:00',
      notes: { GENERAL: 'late flight' },
      paxGuests: [{ firstName: 'Ali', lastName: 'Mammadov' }],
      roomPayer: 'AGENCY',
    };
    const amend = commercialAmendSaveArgs({ mode: 'NEXT_NIGHTS', reason: '' });
    expect(amend.ok).toBe(true);
    if (!amend.ok) return;
    const body = mergeCommercialAmend(full, {
      commercialAmendMode: amend.commercialAmendMode,
      commercialAmendReason: amend.commercialAmendReason,
    });
    expect(body.notes).toEqual(full.notes);
    expect(body.paxGuests).toEqual(full.paxGuests);
    expect(body.checkInDate).toBe(full.checkInDate);
    expect(body.commercialAmendMode).toBe('NEXT_NIGHTS');
    expect(commercialAmendSaveArgs({ mode: 'MOVE_POSTED', reason: '  ' }).ok).toBe(false);
  });

  it('posts the unsaved party to the overlap check', () => {
    const request = guestOverlapRequest({
      reservationId: 'stay-1',
      guestId: 'g1',
      checkIn: '2026-12-10',
      checkOut: '2026-12-12',
      adults: 2,
      guestFullName: 'Ali Mammadov',
      pax: [
        { guestId: 'g1', firstName: 'Ali', lastName: 'Mammadov' },
        { guestId: 'g-new', firstName: 'Leyla', lastName: 'Aliyeva' },
      ],
    });
    expect(request?.method).toBe('POST');
    expect(request?.body).toContain('g-new');
    const create = guestOverlapRequest({
      reservationId: null,
      guestId: 'g1',
      checkIn: '2026-12-10',
      checkOut: '2026-12-12',
      adults: 1,
      pax: [],
    });
    expect(create?.method).toBe('GET');
    expect(create?.url).toContain('guestId=g1');
  });

  it('reads birth date from the profile and phone from a mobile contact', () => {
    const today = '2026-12-13';
    const missingBirth = partyPersonGaps(row, { phone: '+994501112233', sex: 'M', nationality: 'AZ' }, today);
    expect(missingBirth).toContain('birthDate');
    const fromProfile = partyPersonGaps(
      row,
      {
        phone: null,
        sex: 'M',
        nationality: 'AZ',
        birthDate: '1990-04-02',
        contacts: [{ kind: 'MOBILE', value: '+994501112233' }],
      },
      today,
    );
    expect(fromProfile).not.toContain('birthDate');
    expect(fromProfile).not.toContain('phone');
  });
});
