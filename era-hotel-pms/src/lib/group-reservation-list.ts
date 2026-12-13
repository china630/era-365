import { hotelDateKey, stayNights } from '@/lib/hotel-calendar';

/** Front-desk chips on `/fo/groups`. Order is the chip order. */
export const GROUP_LIST_QUEUES = [
  'all',
  'confirmed',
  'inHouse',
  'arrivalsToday',
  'departuresToday',
  'cancelled',
] as const;

export type GroupListQueue = (typeof GROUP_LIST_QUEUES)[number];

export type GroupListStay = {
  id: string;
  status: string;
  checkInDate?: string | null;
  checkOutDate?: string | null;
  booker?: string | null;
  bookerGuest?: { fullName?: string | null } | null;
  company?: { code?: string | null; name?: string | null } | null;
  guest?: { fullName?: string | null } | null;
  room?: { roomNumber?: string | null } | null;
};

export type GroupListSource = {
  id: string;
  code: string;
  name?: string | null;
  checkInDate?: string | null;
  checkOutDate?: string | null;
  groupBalance?: number | null;
  groupTotal?: number | null;
  agency?: { code?: string | null; name?: string | null } | null;
  reservations: GroupListStay[];
};

export type GroupListStatus =
  | 'OPTION'
  | 'CONFIRMED'
  | 'IN_HOUSE'
  | 'CHECKED_OUT'
  | 'CANCELLED'
  | 'NO_SHOW';

export type GroupListView = {
  id: string;
  title: string;
  /** Muted second line. Null when the code is the title or matches the name. */
  codeLine: string | null;
  responsible: string | null;
  party: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  status: GroupListStatus;
  balance: number | null;
  total: number | null;
  openStayId: string | null;
  search: string;
};

const OPEN = new Set(['OPTION', 'CONFIRMED']);
const CLOSED = new Set(['CHECKED_OUT', 'CANCELLED', 'NO_SHOW']);

function ymd(value: string | null | undefined): string {
  if (!value) return '';
  return hotelDateKey(value);
}

function clean(value: string | null | undefined): string {
  return (value ?? '').trim();
}

export function isGroupListQueue(value: string | null | undefined): value is GroupListQueue {
  return GROUP_LIST_QUEUES.includes(value as GroupListQueue);
}

function stayIn(stay: GroupListStay, group: GroupListSource): string {
  return ymd(stay.checkInDate) || ymd(group.checkInDate);
}

function stayOut(stay: GroupListStay, group: GroupListSource): string {
  return ymd(stay.checkOutDate) || ymd(group.checkOutDate);
}

/** One chip can match a group that also matches another chip. `all` matches every group. */
export function groupMatchesQueue(
  group: GroupListSource,
  queue: GroupListQueue,
  today: string,
): boolean {
  if (queue === 'all') return true;
  const stays = group.reservations;
  if (queue === 'cancelled') {
    return stays.length > 0 && stays.every((stay) => stay.status === 'CANCELLED' || stay.status === 'NO_SHOW');
  }
  if (queue === 'inHouse') return stays.some((stay) => stay.status === 'IN_HOUSE');
  if (queue === 'arrivalsToday') {
    return stays.some((stay) => OPEN.has(stay.status) && stayIn(stay, group) === today);
  }
  if (queue === 'departuresToday') {
    return stays.some((stay) => stay.status === 'IN_HOUSE' && stayOut(stay, group) === today);
  }
  return stays.some((stay) => OPEN.has(stay.status) && stayIn(stay, group) >= today);
}

/** Operational badge: in-house wins, then an open hold, then a fully closed group. */
export function groupListStatus(stays: GroupListStay[]): GroupListStatus {
  if (stays.some((stay) => stay.status === 'IN_HOUSE')) return 'IN_HOUSE';
  if (stays.some((stay) => stay.status === 'CONFIRMED')) return 'CONFIRMED';
  if (stays.some((stay) => stay.status === 'OPTION')) return 'OPTION';
  if (stays.length > 0 && stays.every((stay) => stay.status === 'CANCELLED' || stay.status === 'NO_SHOW')) {
    return stays.every((stay) => stay.status === 'NO_SHOW') ? 'NO_SHOW' : 'CANCELLED';
  }
  if (stays.some((stay) => stay.status === 'CHECKED_OUT')) return 'CHECKED_OUT';
  const first = stays[0]?.status;
  if (
    first === 'OPTION' ||
    first === 'CONFIRMED' ||
    first === 'IN_HOUSE' ||
    first === 'CHECKED_OUT' ||
    first === 'CANCELLED' ||
    first === 'NO_SHOW'
  ) {
    return first;
  }
  return 'CONFIRMED';
}

/** Booker on an open room, else any room. One name, never the rooming list. */
export function groupResponsibleName(stays: GroupListStay[]): string | null {
  const ordered = [
    ...stays.filter((stay) => !CLOSED.has(stay.status)),
    ...stays.filter((stay) => CLOSED.has(stay.status)),
  ];
  for (const stay of ordered) {
    const fromGuest = clean(stay.bookerGuest?.fullName);
    if (fromGuest) return fromGuest;
    const fromText = clean(stay.booker);
    if (fromText) return fromText;
  }
  return null;
}

function representativeCompany(stays: GroupListStay[]): { code?: string | null; name?: string | null } | null {
  const ordered = [
    ...stays.filter((stay) => !CLOSED.has(stay.status)),
    ...stays,
  ];
  for (const stay of ordered) {
    if (stay.company?.code || stay.company?.name) return stay.company;
  }
  return null;
}

export function groupPartyLabel(
  agency: GroupListSource['agency'],
  stays: GroupListStay[],
): string {
  const agencyLabel = clean(agency?.name) || clean(agency?.code);
  const company = representativeCompany(stays);
  const companyLabel = clean(company?.name) || clean(company?.code);
  const parts = [agencyLabel, companyLabel].filter((part, index, all) => part && all.indexOf(part) === index);
  return parts.join(' · ');
}

function stayWindow(group: GroupListSource): { checkIn: string; checkOut: string } {
  const starts = group.reservations.map((stay) => stayIn(stay, group)).filter(Boolean).sort();
  const ends = group.reservations.map((stay) => stayOut(stay, group)).filter(Boolean).sort();
  const checkIn = ymd(group.checkInDate) || starts[0] || '';
  const checkOut = ymd(group.checkOutDate) || ends.at(-1) || checkIn;
  return { checkIn, checkOut };
}

function openStayId(stays: GroupListStay[]): string | null {
  const inHouse = stays.find((stay) => stay.status === 'IN_HOUSE');
  if (inHouse) return inHouse.id;
  const open = stays.find((stay) => OPEN.has(stay.status));
  if (open) return open.id;
  return stays[0]?.id ?? null;
}

export function presentGroupRow(group: GroupListSource): GroupListView {
  const name = clean(group.name);
  const code = clean(group.code);
  const title = name || code;
  const codeLine = code && code.localeCompare(name, undefined, { sensitivity: 'accent' }) !== 0 ? code : null;
  const window = stayWindow(group);
  const nights =
    window.checkIn && window.checkOut ? stayNights(window.checkIn, window.checkOut) : 0;
  const responsible = groupResponsibleName(group.reservations);
  const party = groupPartyLabel(group.agency, group.reservations);
  const guestBits = group.reservations
    .map((stay) => `${stay.guest?.fullName ?? ''} ${stay.room?.roomNumber ?? ''}`)
    .join(' ');
  return {
    id: group.id,
    title,
    codeLine: name ? codeLine : null,
    responsible,
    party,
    checkIn: window.checkIn,
    checkOut: window.checkOut,
    nights,
    rooms: group.reservations.length,
    status: groupListStatus(group.reservations),
    balance: group.groupBalance ?? null,
    total: group.groupTotal ?? null,
    openStayId: openStayId(group.reservations),
    search: [code, name, party, responsible ?? '', guestBits].join(' ').toLowerCase(),
  };
}

export function groupStayOverlapsRange(
  view: Pick<GroupListView, 'checkIn' | 'checkOut'>,
  dateFrom: string,
  dateTo: string,
): boolean {
  if (!dateFrom && !dateTo) return true;
  if (!view.checkIn) return false;
  const end = view.checkOut || view.checkIn;
  if (dateFrom && end < dateFrom) return false;
  if (dateTo && view.checkIn > dateTo) return false;
  return true;
}
