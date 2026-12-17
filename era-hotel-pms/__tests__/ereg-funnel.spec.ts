import {
  funnelFromPortalCode,
  isForeignNationality,
  migrationSkuActive,
  planCheckInEnqueue,
  planCheckOut,
} from '@/lib/migration/ereg-funnel';

describe('migration funnel and SKU', () => {
  it('does not queue when the migration SKU is off, and queues only foreigners', () => {
    expect(migrationSkuActive(['hotel_core'])).toBe(false);
    expect(migrationSkuActive(['migration_pro'])).toBe(true);
    expect(isForeignNationality('AZ')).toBe(false);
    expect(isForeignNationality(null)).toBe(false);
    expect(isForeignNationality('TR')).toBe(true);

    expect(
      planCheckInEnqueue({
        skuActive: false,
        guests: [{ guestId: 'g1', nationality: 'TR', openStatus: null }],
      }),
    ).toEqual([]);

    expect(
      planCheckInEnqueue({
        skuActive: true,
        guests: [
          { guestId: 'az', nationality: 'AZ', openStatus: null },
          { guestId: 'tr', nationality: 'TR', openStatus: null },
          { guestId: 'de', nationality: 'DE', openStatus: 'TO_SEND' },
        ],
      }),
    ).toEqual([{ guestId: 'tr', status: 'TO_SEND' }]);
  });

  it('moves a sent stay to NEEDS_TERMINATION on check-out and keeps the flag during sync', () => {
    const queued = planCheckInEnqueue({
      skuActive: true,
      guests: [{ guestId: 'tr', nationality: 'TR', openStatus: null }],
    });
    expect(queued[0]?.status).toBe('TO_SEND');
    const submitted = funnelFromPortalCode(2, 'TO_SEND');
    expect(submitted).toBe('SUBMITTED');
    const active = funnelFromPortalCode(1, submitted);
    expect(active).toBe('ACTIVE');
    const flagged = planCheckOut(active);
    expect(flagged).toBe('NEEDS_TERMINATION');
    expect(planCheckOut('TO_SEND')).toBe('TO_SEND');
    expect(funnelFromPortalCode(1, 'NEEDS_TERMINATION')).toBe('NEEDS_TERMINATION');
    expect(funnelFromPortalCode(10, 'NEEDS_TERMINATION')).toBe('TERMINATED');
    expect(funnelFromPortalCode(4, 'SUBMITTED')).toBe('REJECTED');
    expect(funnelFromPortalCode(7, 'ACTIVE')).toBe('CANCELLED');
  });
});
