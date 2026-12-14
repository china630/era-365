import {
  hotelStayDayGap,
  inHouseDeparturePlane,
  resolveStayWindowPlane,
  stayActionForPlane,
} from '@/lib/stay-window-plane';

describe('resolveStayWindowPlane', () => {
  const today = '2026-09-10';

  it('shows early arrival before the check-in date', () => {
    const kind = resolveStayWindowPlane({
      checkIn: '2026-09-12',
      checkOut: '2026-09-20',
      status: 'CONFIRMED',
      todayKey: today,
    });
    expect(kind).toBe('earlyArrival');
    expect(stayActionForPlane(kind)).toBe('earlyCheckIn');
    expect(hotelStayDayGap('2026-09-12', today)).toBe(2);
  });

  it('shows arrival on the check-in date', () => {
    expect(
      resolveStayWindowPlane({
        checkIn: '2026-09-10',
        checkOut: '2026-09-20',
        status: 'CONFIRMED',
        todayKey: today,
      }),
    ).toBe('arrival');
  });

  it('shows early checkout while the guest is in house before departure', () => {
    expect(
      resolveStayWindowPlane({
        checkIn: '2026-09-01',
        checkOut: '2026-09-20',
        status: 'IN_HOUSE',
        todayKey: today,
      }),
    ).toBe('earlyCheckout');
  });

  it('uses the open business day when the wall calendar has already rolled', () => {
    const stay = {
      checkIn: '2026-12-13',
      checkOut: '2026-12-14',
      status: 'IN_HOUSE' as const,
    };
    // Business day 13, wall calendar 14, planned checkout 14 → early check-out.
    expect(resolveStayWindowPlane({ ...stay, todayKey: '2026-12-13' })).toBe('earlyCheckout');
    expect(stayActionForPlane('earlyCheckout')).toBe('earlyCheckOut');
    expect(inHouseDeparturePlane(stay.checkOut, '2026-12-13')).toBe('earlyCheckout');
    // Business day reaches checkout → confirm check-out. Wall calendar is not an input.
    expect(resolveStayWindowPlane({ ...stay, todayKey: '2026-12-14' })).toBe('departure');
    expect(stayActionForPlane('departure')).toBe('checkOut');
    expect(inHouseDeparturePlane(stay.checkOut, '2026-12-14')).toBe('departure');
  });

  it('shows departure on the check-out date', () => {
    const kind = resolveStayWindowPlane({
      checkIn: '2026-09-01',
      checkOut: '2026-09-10',
      status: 'IN_HOUSE',
      todayKey: today,
    });
    expect(kind).toBe('departure');
    expect(stayActionForPlane(kind)).toBe('checkOut');
  });
});
