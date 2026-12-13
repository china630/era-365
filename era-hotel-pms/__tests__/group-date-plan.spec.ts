import { planGroupDateChange } from '@/lib/group-date-plan';

describe('planGroupDateChange', () => {
  const confirmed = {
    id: 'open',
    status: 'CONFIRMED',
    checkInDate: '2026-12-20',
    checkOutDate: '2026-12-25',
    roomNumber: '101',
    guestName: 'Ada',
  };
  const inHouse = {
    id: 'live',
    status: 'IN_HOUSE',
    checkInDate: '2026-12-10',
    checkOutDate: '2026-12-20',
    roomNumber: '102',
    guestName: 'Bea',
  };

  it('skips closed rooms and moves an open room', () => {
    const plans = planGroupDateChange(
      [confirmed, { ...confirmed, id: 'done', status: 'CHECKED_OUT', roomNumber: '103' }],
      { checkOutDate: '2026-12-28' },
    );
    expect(plans.find((row) => row.reservationId === 'open')).toMatchObject({
      action: 'update',
      checkOut: '2026-12-28',
      checkIn: '2026-12-20',
    });
    expect(plans.find((row) => row.reservationId === 'done')).toMatchObject({
      action: 'skip',
      reason: 'CHECKED_OUT',
    });
  });

  it('keeps an in-house arrival and still moves the departure', () => {
    const [plan] = planGroupDateChange([inHouse], {
      checkInDate: '2026-12-12',
      checkOutDate: '2026-12-22',
    });
    expect(plan).toMatchObject({
      action: 'update',
      checkInKept: true,
      checkIn: '2026-12-10',
      checkOut: '2026-12-22',
    });
  });

  it('skips an in-house room when only the arrival would change', () => {
    const [plan] = planGroupDateChange([inHouse], { checkInDate: '2026-12-12' });
    expect(plan).toMatchObject({ action: 'skip', reason: 'IN_HOUSE_CHECKIN_LOCKED' });
  });
});
