import { describe, expect, it } from 'vitest';
import { cycleSort, compareSortValues } from './tableSort';

describe('tableSort', () => {
  it('cycles asc → desc → reset', () => {
    const a = cycleSort(null, 'receivedAt');
    expect(a).toEqual({ key: 'receivedAt', dir: 'asc' });
    const d = cycleSort(a, 'receivedAt');
    expect(d).toEqual({ key: 'receivedAt', dir: 'desc' });
    expect(cycleSort(d, 'receivedAt')).toBeNull();
  });

  it('newest date is first when desc', () => {
    expect(compareSortValues(2, 1, 'desc')).toBeLessThan(0);
  });
});
