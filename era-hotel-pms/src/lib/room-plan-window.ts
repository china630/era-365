import { addBakuDays, todayBakuYmd } from '@era/satellite-kit/time';

/**
 * Room plan opens on the previous Asia/Baku calendar day so yesterday's
 * departures and today's column are both on screen. Not the browser TZ.
 */
export function defaultRoomPlanFromKey(asOf = new Date()): string {
  return addBakuDays(todayBakuYmd(asOf), -1);
}
