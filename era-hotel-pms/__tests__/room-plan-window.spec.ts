import { addBakuDays, todayBakuYmd } from '@era/satellite-kit/time';
import { defaultRoomPlanFromKey } from '@/lib/room-plan-window';

describe('default room plan window', () => {
  it('opens on the previous Asia/Baku day, including across UTC midnight', () => {
    const bakuLateEveningUtc = new Date('2026-12-14T19:30:00.000Z');
    expect(todayBakuYmd(bakuLateEveningUtc)).toBe('2026-12-14');
    expect(defaultRoomPlanFromKey(bakuLateEveningUtc)).toBe('2026-12-13');

    // 21:30 UTC is 01:30 the next calendar day in Asia/Baku (UTC+4).
    const afterBakuMidnight = new Date('2026-12-14T21:30:00.000Z');
    expect(todayBakuYmd(afterBakuMidnight)).toBe('2026-12-15');
    expect(defaultRoomPlanFromKey(afterBakuMidnight)).toBe('2026-12-14');
    expect(defaultRoomPlanFromKey(afterBakuMidnight)).toBe(addBakuDays(todayBakuYmd(afterBakuMidnight), -1));

    const bakuMidnightUtc = new Date('2026-12-14T20:00:00.000Z');
    expect(todayBakuYmd(bakuMidnightUtc)).toBe('2026-12-15');
    expect(defaultRoomPlanFromKey(bakuMidnightUtc)).toBe('2026-12-14');
  });
});
