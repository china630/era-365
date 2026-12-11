import { readFileSync } from 'fs';
import { join } from 'path';
import { handleRouteError } from '@/lib/api-utils';

describe('tours API negatives', () => {
  it('maps IN_HOUSE rule from service', async () => {
    const src = readFileSync(
      join(__dirname, '../nest/native/controllers/tours_departures__id_bookings.ts'),
      'utf8',
    );
    expect(src).toContain('addTourBooking');
    expect(src).not.toContain('try {');
    const filter = readFileSync(join(__dirname, '../nest/native/filters/hotel-exception.filter.ts'), 'utf8');
    expect(filter).toContain('describeRouteError');
    const res = handleRouteError(new Error('Guest must be IN_HOUSE'));
    expect(res.status).toBe(400);
  });
});
