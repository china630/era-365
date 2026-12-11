import { hotelAuthKind } from '../nest/native/public-api.manifest';
import { capAvailabilityByClosedDoors, vacantClosedByRoomType } from '@/lib/closed-door-availability';
import { mergeAmenities, normalizeAmenities, STANDARD_AMENITY_CODES } from '@/lib/hotel-amenities';
import { DEFAULT_HOTEL_POLICY } from '@/lib/services/hotel-policy.service';
import { assertHotelWebsitePublic, hotelSiteHidden } from '@/lib/services/hotel-website.service';
import { describeRouteError } from '@/lib/api-utils';
import { buildWebsiteSeed, defaultBlocks, normalizeBlocks, slugFromPropertyCode } from '@/lib/hotel-website-content';

describe('closed doors and public site', () => {
  it('counts only vacant OOS and OOO doors against sellable quota', () => {
    const counts = vacantClosedByRoomType([
      { roomTypeId: 'rt', inventoryStatus: 'OOO', inHouse: false },
      { roomTypeId: 'rt', inventoryStatus: 'OOS', inHouse: false },
      { roomTypeId: 'rt', inventoryStatus: 'OOO', inHouse: true },
      { roomTypeId: 'rt', inventoryStatus: 'IN_SERVICE', inHouse: false },
    ]);
    expect(counts.get('rt')).toBe(2);
    expect(capAvailabilityByClosedDoors(3, 2)).toBe(1);
    expect(capAvailabilityByClosedDoors(1, 4)).toBe(0);
  });

  it('keeps the standard amenity set and merges room flags over the category', () => {
    expect(STANDARD_AMENITY_CODES).toEqual(
      expect.arrayContaining(['safe', 'wifi', 'sea_view', 'accessible']),
    );
    const merged = mergeAmenities(
      normalizeAmenities({ flags: { wifi: true, safe: true }, custom: ['crib'] }),
      normalizeAmenities({ flags: { wifi: false, balcony: true }, custom: ['crib', 'sofa'] }),
    );
    expect(merged.flags.wifi).toBe(true);
    expect(merged.flags.safe).toBe(true);
    expect(merged.flags.balcony).toBe(true);
    expect(merged.custom).toEqual(['crib', 'sofa']);
  });

  it('hides the public site until the module and the published flag are both on', () => {
    expect(DEFAULT_HOTEL_POLICY.hotelWebsiteBuilderEnabled).toBe(false);
    expect(hotelAuthKind('/api/public/site/demo')).toBe('public');
    expect(hotelAuthKind('/api/public/site/demo/search')).toBe('public');
    try {
      assertHotelWebsitePublic({ moduleEnabled: false, published: true });
      throw new Error('expected hidden');
    } catch (err) {
      expect(describeRouteError(err)).toMatchObject({
        status: 404,
        body: { code: 'HOTEL_SITE_NOT_FOUND' },
      });
    }
    expect(() => hotelSiteHidden()).toThrow(/not found/i);
  });

  it('seeds a slug and the welcome blocks from the hotel profile', () => {
    const seed = buildWebsiteSeed({
      hotelName: 'Harbor House',
      propertyCode: 'HH-01',
      phone: '',
      email: '',
      address: '',
      logoUrl: '',
    });
    expect(seed.slug).toBe(slugFromPropertyCode('HH-01'));
    expect(seed.document.hero.title).toBe('Harbor House');
    expect(normalizeBlocks(defaultBlocks()).map((block) => block.id)).toEqual(
      expect.arrayContaining(['hero', 'booking_search', 'rooms_showcase', 'contacts']),
    );
    expect(seed.document.ota.mode).toBe('internal');
  });
});
