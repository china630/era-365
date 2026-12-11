import {
  ARI_FULL_SYNC_HORIZON_DAYS,
  channelAriHorizon,
  rateMappingsForRoom,
  resolveMappedRatePrice,
} from '@/lib/channel/ota-push.service';

describe('channel rate export', () => {
  it('keeps a 365-day full sync beside the 14-day default', () => {
    expect(channelAriHorizon('default', '2026-01-01').days).toBe(14);
    expect(channelAriHorizon('full', '2026-01-01').days).toBe(ARI_FULL_SYNC_HORIZON_DAYS);
    expect(channelAriHorizon('full', '2026-01-01').toYmd).toBe('2027-01-01');
  });

  it('does not cross-multiply room-specific rate mappings', () => {
    const mappings = [
      { roomTypeId: 'std', otaRateCode: 'RATE-STD', ratePlanId: 'p1' },
      { roomTypeId: 'dlx', otaRateCode: 'RATE-DLX', ratePlanId: 'p1' },
      { roomTypeId: null, otaRateCode: 'RATE-LEGACY', ratePlanId: 'p2' },
    ];
    expect(rateMappingsForRoom(mappings, 'std').map((m) => m.otaRateCode)).toEqual(['RATE-STD']);
    expect(rateMappingsForRoom(mappings, 'suite').map((m) => m.otaRateCode)).toEqual(['RATE-LEGACY']);
  });

  it('fills derived and seasonal prices instead of leaving them empty', () => {
    expect(
      resolveMappedRatePrice({
        directAmount: null,
        sellVersionAmount: 180,
        plan: { type: 'DERIVED', pricePerNight: 0 },
      }),
    ).toBe(180);

    expect(
      resolveMappedRatePrice({
        directAmount: null,
        sellVersionAmount: null,
        plan: {
          type: 'DERIVED',
          pricePerNight: 0,
          adjustmentMode: 'PERCENT',
          adjustmentValue: 10,
          parentAmount: 100,
        },
      }),
    ).toBe(110);
  });
});
