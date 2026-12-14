import { inHouseDeparturePlane } from '@/lib/stay-window-plane';

/**
 * checkoutReservation shortens the stay only when this plane is earlyCheckout.
 * The key is HotelProfile.currentBusinessDate, not the Asia/Baku wall day.
 * Unused-nights refund is a separate calendar path and is not decided here.
 */
describe('checkout early window follows the open business day', () => {
  it('business day 13 and checkout 14 is early even when the wall calendar is 14', () => {
    expect(inHouseDeparturePlane('2026-12-14', '2026-12-13')).toBe('earlyCheckout');
  });

  it('business day on the checkout date is a regular departure', () => {
    expect(inHouseDeparturePlane('2026-12-14', '2026-12-14')).toBe('departure');
  });

  it('a business day after checkout stays a regular departure', () => {
    expect(inHouseDeparturePlane('2026-12-14', '2026-12-15')).toBe('departure');
  });
});
