import {
  ageYearsOn,
  gapsForStay,
  guestIdentityGaps,
  isMinorGuest,
  operationalGaps,
  operationalGapsForPax,
  reservationGuestIdForParty,
} from '@/lib/guest-stay-requirements';

const TODAY = '2026-10-07';

function guest(partial: Record<string, unknown> = {}) {
  return {
    id: 'g1',
    fullName: 'Ali Mammadov',
    firstName: 'Ali',
    lastName: 'Mammadov',
    nationality: 'AZ',
    sex: 'M',
    birthDate: new Date('1990-04-01T00:00:00.000Z'),
    phone: '+994501112233',
    documents: [] as Array<{ docType: string; docNumber: string }>,
    contacts: [] as Array<{ kind: string; value: string }>,
    ...partial,
  };
}

describe('guest stay requirements', () => {
  it('requires only a first and last name to save a guest', () => {
    expect(
      guestIdentityGaps({
        firstName: 'Ali',
        lastName: 'Mammadov',
        sex: '',
        birthDate: '',
        nationality: '',
      }),
    ).toEqual([]);
    expect(
      guestIdentityGaps({ firstName: ' ', lastName: '', sex: '', birthDate: '', nationality: '' }),
    ).toEqual(['firstName', 'lastName']);
  });

  it('treats a guest under 18 as a minor from the birth date', () => {
    expect(ageYearsOn('2010-10-08', TODAY)).toBe(15);
    expect(ageYearsOn('2008-10-07', TODAY)).toBe(18);
    expect(isMinorGuest({ birthDate: '2010-01-01' }, TODAY)).toBe(true);
    expect(isMinorGuest({ birthDate: '2000-01-01', age: 10 }, TODAY)).toBe(false);
    expect(isMinorGuest({ age: 12 }, TODAY)).toBe(true);
    expect(isMinorGuest({}, TODAY)).toBe(false);
  });

  it('does not treat an AZ ID serial as a FIN', () => {
    expect(
      operationalGaps(
        {
          name: 'Ali',
          sex: 'M',
          nationality: 'AZ',
          birthDate: '1990-01-01',
          phone: '+994501112233',
          documents: [{ docType: 'ID_CARD', docNumber: 'AB2216647' }],
        },
        TODAY,
      ),
    ).toEqual(['document']);
    expect(
      operationalGaps(
        {
          name: 'Ali',
          sex: 'M',
          nationality: 'AZ',
          birthDate: '1990-01-01',
          phone: '+994501112233',
          idCardNo: 'AB2216647',
          documents: [{ docType: 'FIN', docNumber: '0YXFST6' }],
        },
        TODAY,
      ),
    ).toEqual([]);
  });

  it('requires a phone only for an AZ adult, and a document for everyone', () => {
    expect(
      operationalGaps(
        { name: 'Ali', sex: 'M', nationality: 'AZ', birthDate: '1990-01-01', phone: '', documents: [] },
        TODAY,
      ),
    ).toEqual(['phone', 'document']);
    expect(
      operationalGaps(
        { name: 'Ali', sex: 'M', nationality: 'AZ', birthDate: '', phone: '', documents: [] },
        TODAY,
      ),
    ).toEqual(['birthDate', 'phone', 'document']);
    expect(
      operationalGaps(
        {
          name: 'Child',
          sex: 'F',
          nationality: 'AZ',
          birthDate: '2016-01-01',
          documents: [{ docType: 'FIN', docNumber: 'ABC1234' }],
        },
        TODAY,
      ),
    ).toEqual([]);
    expect(
      operationalGaps(
        {
          name: 'Ivan',
          sex: 'M',
          nationality: 'RU',
          birthDate: '1980-01-01',
          idCardNo: 'FIN1',
          passportNo: 'P1',
        },
        TODAY,
      ),
    ).toEqual([]);
    expect(
      operationalGaps(
        { name: 'Ivan', sex: 'M', nationality: 'RU', birthDate: '2015-01-01', idCardNo: 'FIN1' },
        TODAY,
      ),
    ).toEqual(['document']);
  });

  it('uses the party passport and skips an empty or departed companion', () => {
    const gaps = gapsForStay(
      {
        guest: guest({ phone: null, documents: [] }),
        paxGuests: [
          {
            id: 'p1',
            guestId: 'g1',
            firstName: 'Ali',
            lastName: 'Mammadov',
            nationality: 'AZ',
            birthDate: new Date('1990-04-01T00:00:00.000Z'),
            age: null,
            sex: 'M',
            idCardNo: null,
            passportNo: 'AA1234567',
            departedAt: null,
            guest: null,
          },
          {
            id: 'p2',
            guestId: null,
            firstName: '',
            lastName: '',
            nationality: null,
            birthDate: null,
            age: null,
            idCardNo: null,
            passportNo: null,
            departedAt: null,
            guest: null,
          },
          {
            id: 'p3',
            guestId: 'g2',
            firstName: 'Sara',
            lastName: 'Mammadova',
            nationality: 'AZ',
            birthDate: new Date('2018-05-01T00:00:00.000Z'),
            age: 8,
            idCardNo: null,
            passportNo: null,
            departedAt: new Date('2026-10-01T00:00:00.000Z'),
            guest: guest({
              id: 'g2',
              fullName: 'Sara Mammadova',
              firstName: 'Sara',
              lastName: 'Mammadova',
              phone: null,
              birthDate: new Date('2018-05-01T00:00:00.000Z'),
            }),
          },
        ],
      },
      TODAY,
    );
    expect(gaps).toEqual([{ name: 'Ali Mammadov', gaps: ['phone'] }]);
  });

  it('lists the same missing fields for one sanatorium guest, including a placeholder name', () => {
    const gap = operationalGapsForPax(
      {
        id: 'p1',
        guestId: null,
        firstName: 'ГОСТ',
        lastName: '1',
        sex: null,
        nationality: null,
        birthDate: null,
        age: null,
        idCardNo: null,
        passportNo: null,
        departedAt: null,
        guest: null,
      },
      TODAY,
    );
    expect(gap).toEqual({ name: 'ГОСТ 1', gaps: ['sex', 'birthDate', 'nationality'] });
  });

  it('asks for gender and citizenship only when they are missing at check-in', () => {
    expect(
      operationalGaps(
        { name: 'Ali', sex: '', nationality: '', birthDate: '1990-01-01' },
        TODAY,
      ),
    ).toEqual(['sex', 'nationality']);
  });
});

describe('check-in after a companion is removed', () => {
  const primary = guest({
    id: 'g-primary',
    fullName: 'Ali Mammadov',
    firstName: 'Ali',
    lastName: 'Mammadov',
    documents: [{ docType: 'FIN', docNumber: 'ABC1234' }],
  });
  const removed = guest({
    id: 'g-removed',
    fullName: 'Sara Mammadova',
    firstName: 'Sara',
    lastName: 'Mammadova',
    sex: null,
    nationality: null,
    birthDate: null,
    phone: null,
    documents: [],
  });

  function partyRow(
    person: ReturnType<typeof guest>,
    partial: Record<string, unknown> = {},
  ) {
    return {
      id: `pax-${person.id}`,
      guestId: person.id,
      firstName: person.firstName,
      lastName: person.lastName,
      sex: person.sex,
      nationality: person.nationality,
      birthDate: person.birthDate,
      age: null,
      idCardNo: null,
      passportNo: null,
      departedAt: null,
      guest: person,
      isPrimary: false,
      ...partial,
    };
  }

  it('moves Reservation.guestId onto the remaining primary when the linked guest is dropped', () => {
    expect(
      reservationGuestIdForParty('g-removed', [
        { guestId: 'g-primary', isPrimary: true },
        { guestId: 'g-removed', isPrimary: false },
      ]),
    ).toBe('g-removed');
    expect(
      reservationGuestIdForParty('g-removed', [{ guestId: 'g-primary', isPrimary: true }]),
    ).toBe('g-primary');
    expect(
      reservationGuestIdForParty('g-primary', [
        { guestId: 'g-primary', isPrimary: true },
        { guestId: 'g-removed', isPrimary: false },
      ]),
    ).toBe('g-primary');
  });

  it('lets check-in pass after the incomplete companion is removed and the link moves', () => {
    const savedParty = [partyRow(primary, { isPrimary: true })];
    const nextGuestId = reservationGuestIdForParty('g-removed', savedParty);
    expect(nextGuestId).toBe('g-primary');
    expect(
      gapsForStay(
        {
          guest: primary,
          paxGuests: savedParty,
        },
        TODAY,
      ),
    ).toEqual([]);
  });

  it('does not ask the removed guest for documents when the header link is still stale', () => {
    expect(
      gapsForStay(
        {
          guest: removed,
          paxGuests: [partyRow(primary, { isPrimary: true })],
        },
        TODAY,
      ),
    ).toEqual([]);
  });

  it('still blocks check-in when the remaining guest is missing required fields', () => {
    const incomplete = guest({
      id: 'g-primary',
      fullName: 'Ali Mammadov',
      firstName: 'Ali',
      lastName: 'Mammadov',
      sex: null,
      nationality: null,
      birthDate: null,
      phone: null,
      documents: [],
    });
    const gaps = gapsForStay(
      {
        guest: incomplete,
        paxGuests: [partyRow(incomplete, { isPrimary: true })],
      },
      TODAY,
    );
    expect(gaps.map((row) => row.name)).toEqual(['Ali Mammadov']);
    expect(gaps[0]?.gaps).toEqual(expect.arrayContaining(['sex', 'birthDate', 'nationality']));
  });

  it('still checks the header guest when the party has no named row', () => {
    const gaps = gapsForStay(
      {
        guest: removed,
        paxGuests: [
          {
            id: 'empty',
            guestId: null,
            firstName: '',
            lastName: '',
            nationality: null,
            birthDate: null,
            age: null,
            idCardNo: null,
            passportNo: null,
            departedAt: null,
            guest: null,
          },
        ],
      },
      TODAY,
    );
    expect(gaps.map((row) => row.name)).toEqual(['Sara Mammadova']);
  });
});
