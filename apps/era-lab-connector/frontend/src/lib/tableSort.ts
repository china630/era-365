export type SortDir = 'asc' | 'desc';
export type SortState = { key: string; dir: SortDir } | null;

const memory = new Map<string, SortState>();

export function cycleSort(current: SortState, key: string): SortState {
  if (!current || current.key !== key) return { key, dir: 'asc' };
  if (current.dir === 'asc') return { key, dir: 'desc' };
  return null;
}

export function loadSort(tableId: string, fallback: SortState): SortState {
  if (memory.has(tableId)) return memory.get(tableId) ?? fallback;
  try {
    const raw = localStorage.getItem(`era.lab.sort.${tableId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as SortState;
    if (parsed && parsed.key && (parsed.dir === 'asc' || parsed.dir === 'desc')) return parsed;
    if (parsed === null) return null;
  } catch {
    /* ignore */
  }
  return fallback;
}

export function saveSort(tableId: string, state: SortState) {
  memory.set(tableId, state);
  try {
    localStorage.setItem(`era.lab.sort.${tableId}`, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function compareSortValues(a: string | number, b: string | number, dir: SortDir): number {
  const m = dir === 'asc' ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return (a - b) * m;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }) * m;
}

export function sortRows<T>(rows: T[], state: SortState, value: (row: T, key: string) => string | number): T[] {
  if (!state) return rows;
  return [...rows].sort((a, b) => compareSortValues(value(a, state.key), value(b, state.key), state.dir));
}
