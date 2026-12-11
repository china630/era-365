import { bakuCivilUtcDate } from '@era/satellite-kit/time';
import { addHotelDays, hotelDateKey } from '@/lib/hotel-calendar';

export type AriPushWindow = {
  from: Date;
  to: Date;
  roomTypeIds?: string[];
};

/**
 * Fire-and-forget ARI enqueue. Failures stay off the caller path
 * (reservation save / rate edit must succeed even if Channex is down).
 */
export function scheduleChannelAriPush(input: AriPushWindow): void {
  void import('@/lib/channel/ota-push.service')
    .then(({ runScheduledChannelAriPush }) => runScheduledChannelAriPush(input))
    .catch((err) => console.error('channel ARI auto-push failed', err));
}

/** Inclusive civil dates → exclusive night end used by availability. */
export function inclusiveRateWindow(from: Date, to: Date): { from: Date; to: Date } {
  return {
    from,
    to: bakuCivilUtcDate(addHotelDays(hotelDateKey(to), 1)),
  };
}
