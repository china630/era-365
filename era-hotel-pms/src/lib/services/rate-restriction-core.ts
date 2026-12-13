import { addHotelDays, stayNights } from '@/lib/hotel-calendar';

/** Inclusive civil nights a desk may write in one restrictions bulk edit. */
export const MAX_RESTRICTION_RANGE_DAYS = 366;
/** room types × rate plans × dates in one bulk request. */
export const MAX_RESTRICTION_BULK_CELLS = 4000;

export type RestrictionViolationCode =
  | 'RATE_STOP_SELL'
  | 'CLOSED_TO_ARRIVAL'
  | 'CLOSED_TO_DEPARTURE'
  | 'MIN_STAY'
  | 'MAX_STAY';

export type RestrictionViolation = {
  code: RestrictionViolationCode;
  message: string;
  date?: string;
  nights?: number;
  limit?: number;
};

export class StayRestrictionError extends Error {
  status = 409;
  code: RestrictionViolationCode;
  date?: string;
  nights?: number;
  limit?: number;

  constructor(violation: RestrictionViolation) {
    super(violation.message);
    this.name = 'StayRestrictionError';
    this.code = violation.code;
    this.date = violation.date;
    this.nights = violation.nights;
    this.limit = violation.limit;
  }
}

export type RestrictionCell = {
  date: string;
  minStayArrival: number | null;
  minStayThrough: number | null;
  maxStay: number | null;
  closedToArrival: boolean;
  closedToDeparture: boolean;
  stopSell: boolean;
};

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export function assertCivilDate(value: string, label: string): string {
  if (!YMD.test(value)) throw new Error(`${label} date is invalid`);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error(`${label} date is invalid`);
  }
  return value;
}

export function civilDate(ymd: string): Date {
  return new Date(`${assertCivilDate(ymd, 'Rate')}T00:00:00.000Z`);
}

/** Inclusive civil dates. Throws when the window is inverted or longer than a sell year. */
export function eachCivilDate(fromYmd: string, toYmd: string): string[] {
  const from = assertCivilDate(fromYmd, 'From');
  const to = assertCivilDate(toYmd, 'To');
  if (to < from) throw new Error('Date range is invalid');
  const out: string[] = [];
  let cursor = from;
  while (cursor <= to) {
    out.push(cursor);
    if (out.length > MAX_RESTRICTION_RANGE_DAYS) {
      throw new Error(`Date range exceeds ${MAX_RESTRICTION_RANGE_DAYS} days`);
    }
    cursor = addHotelDays(cursor, 1);
  }
  return out;
}

/** `weekdays` uses UTC civil day: 0 = Sunday … 6 = Saturday. Empty means every day. */
export function datesMatchingWeekdays(fromYmd: string, toYmd: string, weekdays: number[]): string[] {
  const days = eachCivilDate(fromYmd, toYmd);
  if (!weekdays.length) return days;
  const allowed = new Set(weekdays);
  return days.filter((ymd) => allowed.has(new Date(`${ymd}T00:00:00.000Z`).getUTCDay()));
}

export function stayNightKeys(checkInYmd: string, checkOutYmd: string): string[] {
  const nights = stayNights(checkInYmd, checkOutYmd);
  const out: string[] = [];
  for (let i = 0; i < nights; i++) out.push(addHotelDays(checkInYmd, i));
  return out;
}

function cellOn(cells: RestrictionCell[], ymd: string): RestrictionCell | undefined {
  return cells.find((cell) => cell.date === ymd);
}

/**
 * Channex-shaped stay rules for one room type and rate plan.
 * Stop-sell and min-stay-through apply to occupied nights.
 * CTA applies to the arrival date. CTD applies to the departure date.
 * maxStay is the tightest maximum on arrival or any occupied night.
 */
export function evaluateStayRestrictions(input: {
  checkIn: string;
  checkOut: string;
  cells: RestrictionCell[];
  /** Stop-sell (and min-stay-through, when length is enforced) only on these nights. */
  onlyNights?: string[];
  /** Default true. False skips closed-to-arrival. */
  enforceArrival?: boolean;
  /** Default true. False skips closed-to-departure. */
  enforceDeparture?: boolean;
  /** Default true. False skips min-stay and max-stay. */
  enforceLength?: boolean;
}): RestrictionViolation | null {
  const checkIn = input.checkIn.slice(0, 10);
  const checkOut = input.checkOut.slice(0, 10);
  const nights = stayNightKeys(checkIn, checkOut);
  if (nights.length === 0) return null;
  const stopNights = input.onlyNights ?? nights;
  const enforceArrival = input.enforceArrival !== false;
  const enforceDeparture = input.enforceDeparture !== false;
  const enforceLength = input.enforceLength !== false;

  for (const night of stopNights) {
    const cell = cellOn(input.cells, night);
    if (cell?.stopSell) {
      return {
        code: 'RATE_STOP_SELL',
        message: `This rate is stop-sell on ${night}`,
        date: night,
        nights: nights.length,
      };
    }
  }

  const arrival = cellOn(input.cells, checkIn);
  if (enforceArrival && arrival?.closedToArrival) {
    return {
      code: 'CLOSED_TO_ARRIVAL',
      message: `Arrival is closed on ${checkIn}`,
      date: checkIn,
      nights: nights.length,
    };
  }

  const departure = cellOn(input.cells, checkOut);
  if (enforceDeparture && departure?.closedToDeparture) {
    return {
      code: 'CLOSED_TO_DEPARTURE',
      message: `Departure is closed on ${checkOut}`,
      date: checkOut,
      nights: nights.length,
    };
  }

  if (!enforceLength) return null;

  const minimums: number[] = [];
  if (arrival?.minStayArrival != null) minimums.push(arrival.minStayArrival);
  const throughNights = input.onlyNights ?? nights;
  for (const night of throughNights) {
    const through = cellOn(input.cells, night)?.minStayThrough;
    if (through != null) minimums.push(through);
  }
  if (minimums.length > 0) {
    const limit = Math.max(...minimums);
    if (nights.length < limit) {
      return {
        code: 'MIN_STAY',
        message: `Minimum stay is ${limit} nights (this stay is ${nights.length})`,
        date: checkIn,
        nights: nights.length,
        limit,
      };
    }
  }

  const maximums: number[] = [];
  if (arrival?.maxStay != null) maximums.push(arrival.maxStay);
  for (const night of nights) {
    const maxStay = cellOn(input.cells, night)?.maxStay;
    if (maxStay != null) maximums.push(maxStay);
  }
  if (maximums.length > 0) {
    const limit = Math.min(...maximums);
    if (nights.length > limit) {
      return {
        code: 'MAX_STAY',
        message: `Maximum stay is ${limit} nights (this stay is ${nights.length})`,
        date: checkIn,
        nights: nights.length,
        limit,
      };
    }
  }

  return null;
}
