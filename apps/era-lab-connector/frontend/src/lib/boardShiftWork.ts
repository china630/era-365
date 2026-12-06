/** Patients kept on the board for the current shift until «End shift» (local only). */
const STORAGE_KEY = 'era.lab.board.shiftWork';

export function readShiftWorkRefs(): string[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
  } catch {
    return [];
  }
}

export function addShiftWorkRef(refCode: string): void {
  const code = refCode.trim();
  if (!code) return;
  const next = new Set(readShiftWorkRefs());
  next.add(code);
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearShiftWorkRefs(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}