import {
  groupReservationsHref,
  groupStayLabel,
  reservationListScope,
} from '@/lib/reservation-list-scope';

describe('reservation list group scope', () => {
  it('defaults unknown scope to all', () => {
    expect(reservationListScope(undefined)).toBe('all');
    expect(reservationListScope('')).toBe('all');
    expect(reservationListScope('both')).toBe('all');
    expect(reservationListScope('individual')).toBe('individual');
    expect(reservationListScope('group')).toBe('group');
  });

  it('labels a group by code and name and links the group list', () => {
    expect(groupStayLabel({ code: 'GRP-47', name: 'Conference' })).toBe('GRP-47 · Conference');
    expect(groupStayLabel({ code: 'GRP-47', name: 'grp-47' })).toBe('GRP-47');
    expect(groupStayLabel({ code: '', name: 'Wedding' })).toBe('Wedding');
    expect(groupReservationsHref({ id: 'g1', code: 'GRP-47', name: 'Conference' })).toBe(
      '/fo/groups?q=GRP-47',
    );
    expect(groupReservationsHref({ id: 'g1', code: 'A B', name: null })).toBe(
      '/fo/groups?q=A%20B',
    );
  });
});
