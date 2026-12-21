import { parseBakuDateTime } from '@era/satellite-kit/time';
import {
  DEFAULT_GMS_SERVICE_HOURS,
  assessGmsWindow,
  holdQueueAcrossClosedWindow,
  normalizeGmsServiceHours,
  twoFactorFailureTone,
} from '@/lib/migration/gms-service-hours';

describe('hotel GMS window from saved settings', () => {
  const initial = DEFAULT_GMS_SERVICE_HOURS;

  it('uses the saved clock: Saturday morning open, 13:00 closed, Sunday closed', () => {
    const saturdayMorning = assessGmsWindow(initial, parseBakuDateTime('2026-12-12', '12:59'));
    expect(saturdayMorning.open).toBe(true);
    expect(saturdayMorning.outside).toBe(false);

    const saturdayAfternoon = assessGmsWindow(initial, parseBakuDateTime('2026-12-12', '13:00'));
    expect(saturdayAfternoon.outside).toBe(true);
    expect(saturdayAfternoon.nextOpenLabel).toBe('2026-12-14 09:00');
    expect(saturdayAfternoon.nextOpenWeekday).toBe('mon');

    const sunday = assessGmsWindow(initial, parseBakuDateTime('2026-12-13', '12:00'));
    expect(sunday.outside).toBe(true);
    expect(sunday.nextOpenLabel).toBe('2026-12-14 09:00');
  });

  it('reads weekday bounds from the passed schedule, not a fixed table', () => {
    const fridayEvening = assessGmsWindow(initial, parseBakuDateTime('2026-12-11', '19:00'));
    expect(fridayEvening.nextOpenLabel).toBe('2026-12-12 09:00');
    expect(fridayEvening.nextOpenWeekday).toBe('sat');

    const mondayClose = assessGmsWindow(initial, parseBakuDateTime('2026-12-14', '18:00'));
    expect(mondayClose.nextOpenLabel).toBe('2026-12-15 09:00');

    const mondayOpen = assessGmsWindow(initial, parseBakuDateTime('2026-12-14', '09:00'));
    expect(mondayOpen.open).toBe(true);

    const hotelSunday = normalizeGmsServiceHours({
      ...initial,
      days: {
        ...initial.days,
        sun: { enabled: true, start: '10:00', end: '12:00' },
        sat: { enabled: true, start: '09:00', end: '14:00' },
      },
    });
    expect(assessGmsWindow(hotelSunday, parseBakuDateTime('2026-12-13', '11:00')).open).toBe(true);
    expect(assessGmsWindow(hotelSunday, parseBakuDateTime('2026-12-12', '13:30')).open).toBe(true);
    expect(assessGmsWindow(hotelSunday, parseBakuDateTime('2026-12-13', '12:00')).outside).toBe(true);
  });

  it('keeps a hotel time zone and skips the check when the hotel turns it off', () => {
    const utcSunday = normalizeGmsServiceHours({
      checkEnabled: true,
      timeZone: 'Etc/UTC',
      days: {
        ...initial.days,
        sun: { enabled: true, start: '10:00', end: '12:00' },
      },
    });
    expect(assessGmsWindow(utcSunday, new Date('2026-12-13T11:00:00Z')).open).toBe(true);
    expect(assessGmsWindow(initial, new Date('2026-12-12T09:00:00Z')).outside).toBe(true);

    const unchecked = normalizeGmsServiceHours({ ...initial, checkEnabled: false });
    const sunday = assessGmsWindow(unchecked, parseBakuDateTime('2026-12-13', '12:00'));
    expect(sunday.open).toBe(true);
    expect(sunday.outside).toBe(false);
  });

  it('does not drop the queue, and a timeout outside the window is informational', () => {
    const queued = [{ eregStatus: 'TO_SEND' }, { eregStatus: 'NEEDS_TERMINATION' }];
    expect(holdQueueAcrossClosedWindow(queued)).toBe(queued);
    const outside = assessGmsWindow(initial, parseBakuDateTime('2026-12-13', '12:00')).outside;
    expect(twoFactorFailureTone(outside, 'timeout')).toBe('info');
    expect(twoFactorFailureTone(outside, 'missing_code')).toBe('info');
    expect(twoFactorFailureTone(outside, 'field')).toBe('error');
    expect(twoFactorFailureTone(false, 'timeout')).toBe('error');
  });
});
