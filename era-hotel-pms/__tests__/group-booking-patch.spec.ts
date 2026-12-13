import {
  cancelableRoomIds,
  defaultBulkDateRoomIds,
  groupDatePatch,
  groupSharedMetadataPatch,
  isPreArrivalStatus,
} from '@/lib/group-booking-patch';

const baseline = {
  name: 'Spring',
  notes: 'Arrive together',
  agencyId: 'ag',
  companyId: 'co',
  bookerGuestId: 'bg',
};

describe('group header patch', () => {
  it('sends only the group name', () => {
    expect(groupSharedMetadataPatch(baseline, { ...baseline, name: 'Spring conference' })).toEqual({
      name: 'Spring conference',
    });
  });

  it('does not null the booker when the responsible person is unchanged', () => {
    const patch = groupSharedMetadataPatch(baseline, { ...baseline, notes: 'Late flight' });
    expect(patch).toEqual({ notes: 'Late flight' });
    expect(patch).not.toHaveProperty('booker');
    expect(patch).not.toHaveProperty('companyId');
    expect(patch).not.toHaveProperty('agencyId');
  });

  it('clears the booker name only when the responsible person is removed', () => {
    expect(groupSharedMetadataPatch(baseline, { ...baseline, bookerGuestId: '' })).toEqual({
      bookerGuestId: null,
      booker: null,
    });
  });

  it('sends a company change without touching the agency', () => {
    expect(groupSharedMetadataPatch(baseline, { ...baseline, companyId: 'co-2' })).toEqual({
      companyId: 'co-2',
    });
  });
});

describe('group date patch', () => {
  const dates = { checkIn: '2026-12-20', checkOut: '2026-12-25' };

  it('sends only a changed check-out', () => {
    expect(groupDatePatch(dates, { ...dates, checkOut: '2026-12-28' })).toEqual({
      checkOutDate: '2026-12-28',
    });
  });

  it('sends nothing when the pickers still match the header', () => {
    expect(groupDatePatch(dates, dates)).toEqual({});
  });
});

describe('group cancel selection', () => {
  const rooms = [
    { id: 'opt', status: 'OPTION' },
    { id: 'ok', status: 'CONFIRMED' },
    { id: 'in', status: 'IN_HOUSE' },
    { id: 'out', status: 'CHECKED_OUT' },
  ];

  it('keeps an in-house room in the default date selection and out of cancel', () => {
    expect(isPreArrivalStatus('IN_HOUSE')).toBe(false);
    expect(isPreArrivalStatus('CONFIRMED')).toBe(true);
    const dates = defaultBulkDateRoomIds(rooms);
    expect(dates).toEqual(['opt', 'ok', 'in']);
    expect(cancelableRoomIds(rooms, dates)).toEqual(['opt', 'ok']);
    expect(cancelableRoomIds(rooms, ['opt', 'in', 'out', 'ok'])).toEqual(['opt', 'ok']);
  });
});
