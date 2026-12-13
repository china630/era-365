import {
  groupMatchesQueue,
  groupResponsibleName,
  presentGroupRow,
  type GroupListSource,
} from '@/lib/group-reservation-list';

const today = '2026-12-13';

function stay(partial: Partial<GroupListSource['reservations'][number]> & { id: string; status: string }) {
  return {
    checkInDate: '2026-12-20',
    checkOutDate: '2026-12-25',
    guest: { fullName: `ABV ${partial.id}` },
    ...partial,
  };
}

function group(reservations: GroupListSource['reservations']): GroupListSource {
  return {
    id: 'g1',
    code: 'GRP-20',
    name: 'Spring conference',
    agency: { code: 'AG', name: 'Atlas' },
    reservations,
  };
}

describe('group reservation list', () => {
  const twenty = Array.from({ length: 20 }, (_, index) =>
    stay({
      id: `r${index}`,
      status: index === 0 ? 'IN_HOUSE' : 'CONFIRMED',
      bookerGuest: index === 0 ? { fullName: 'Booker One' } : null,
      guest: { fullName: `ABV ${String(index + 1).padStart(2, '0')}` },
    }),
  );

  it('keeps one responsible name and a room count for a 20-room group', () => {
    const view = presentGroupRow(group(twenty));
    expect(view.responsible).toBe('Booker One');
    expect(view.rooms).toBe(20);
    expect(view.title).toBe('Spring conference');
    expect(view.codeLine).toBe('GRP-20');
    expect(view.openStayId).toBe('r0');
    expect(view).not.toHaveProperty('guests');
    expect(view.search).toContain('abv 20');
  });

  it('omits the code line when it matches the name', () => {
    const view = presentGroupRow({ ...group([]), name: 'GRP-20', code: 'grp-20' });
    expect(view.codeLine).toBeNull();
  });

  it('uses an em dash path when the booker is unset', () => {
    expect(groupResponsibleName([stay({ id: 'a', status: 'CONFIRMED', booker: '  ' })])).toBeNull();
  });

  it('places a group on the queues derived from its rooms', () => {
    const source = group([
      stay({ id: 'in', status: 'IN_HOUSE', checkInDate: '2026-12-10', checkOutDate: today }),
      stay({ id: 'soon', status: 'CONFIRMED', checkInDate: today, checkOutDate: '2026-12-20' }),
      stay({ id: 'out', status: 'CHECKED_OUT' }),
    ]);
    expect(groupMatchesQueue(source, 'all', today)).toBe(true);
    expect(groupMatchesQueue(source, 'inHouse', today)).toBe(true);
    expect(groupMatchesQueue(source, 'departuresToday', today)).toBe(true);
    expect(groupMatchesQueue(source, 'arrivalsToday', today)).toBe(true);
    expect(groupMatchesQueue(source, 'confirmed', today)).toBe(true);
    expect(groupMatchesQueue(source, 'cancelled', today)).toBe(false);
  });

  it('treats a fully cancelled group as cancelled only', () => {
    const source = group([
      stay({ id: 'a', status: 'CANCELLED' }),
      stay({ id: 'b', status: 'NO_SHOW' }),
    ]);
    expect(groupMatchesQueue(source, 'cancelled', today)).toBe(true);
    expect(groupMatchesQueue(source, 'inHouse', today)).toBe(false);
    expect(presentGroupRow(source).status).toBe('CANCELLED');
  });
});
