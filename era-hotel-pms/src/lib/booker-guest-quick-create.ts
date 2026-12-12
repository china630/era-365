import { guestComposedFullName } from '@/lib/guest-identity.shared';

/** Guest row used by the group-booking booker / contact picker. */
export type BookerGuestOption = {
  id: string;
  label: string;
  email: string;
  phone: string;
};

export type BookerGuestDraft = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
};

export type BookerGuestCreateBody = {
  fullName: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  nationality: 'AZ';
};

export type BookerGuestCreateResult =
  | { ok: true; guest: BookerGuestOption; options: BookerGuestOption[]; duplicate: boolean }
  | { ok: false; field?: 'firstName' | 'lastName' | 'email'; error?: unknown };

export function normalizePersonText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export function phoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/** Same subscriber: exact digits, or a local number with a leading 0 against the international form. */
export function phonesMatch(left: string, right: string): boolean {
  const a = phoneDigits(left).replace(/^0+/, '');
  const b = phoneDigits(right).replace(/^0+/, '');
  if (a.length < 7 || b.length < 7) return false;
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= 9 && longer.endsWith(shorter);
}

export function splitQueryName(query: string): { firstName: string; lastName: string } {
  const parts = query.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0]!, lastName: '' };
  return { firstName: parts[0]!, lastName: parts.slice(1).join(' ') };
}

export function bookerGuestDraftError(
  draft: BookerGuestDraft,
): 'firstName' | 'lastName' | 'email' | null {
  if (!draft.firstName.trim()) return 'firstName';
  if (!draft.lastName.trim()) return 'lastName';
  const email = draft.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'email';
  return null;
}

export function bookerGuestCreateBody(draft: BookerGuestDraft): BookerGuestCreateBody {
  const firstName = draft.firstName.trim();
  const lastName = draft.lastName.trim();
  return {
    fullName: guestComposedFullName({ firstName, lastName }),
    firstName,
    lastName,
    phone: draft.phone.trim() || null,
    email: draft.email.trim() || null,
    nationality: 'AZ',
  };
}

export function bookerGuestsFromPayload(payload: unknown): BookerGuestOption[] {
  const rows: unknown[] = Array.isArray(payload)
    ? payload
    : payload &&
        typeof payload === 'object' &&
        Array.isArray((payload as { items?: unknown }).items)
      ? (payload as { items: unknown[] }).items
      : [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== 'object') return [];
    const rec = row as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id : '';
    if (!id) return [];
    const fullName = typeof rec.fullName === 'string' ? rec.fullName : '';
    const firstName = typeof rec.firstName === 'string' ? rec.firstName : '';
    const lastName = typeof rec.lastName === 'string' ? rec.lastName : '';
    const label = fullName.trim() || `${firstName} ${lastName}`.trim();
    return [
      {
        id,
        label,
        email: typeof rec.email === 'string' ? rec.email : '',
        phone: typeof rec.phone === 'string' ? rec.phone : '',
      },
    ];
  });
}

/** Email, phone, or a contact-less exact name already in the picker. */
export function findDuplicateBookerGuest(
  options: BookerGuestOption[],
  draft: BookerGuestDraft,
): BookerGuestOption | null {
  const email = draft.email.trim().toLowerCase();
  const digits = phoneDigits(draft.phone).replace(/^0+/, '');
  for (const option of options) {
    if (email && option.email.trim().toLowerCase() === email) return option;
    if (phonesMatch(draft.phone, option.phone)) return option;
  }
  const name = normalizePersonText(
    guestComposedFullName({ firstName: draft.firstName, lastName: draft.lastName }),
  );
  if (!email && digits.length < 7 && name) {
    return options.find((option) => normalizePersonText(option.label) === name) ?? null;
  }
  return null;
}

export function upsertBookerGuest(
  options: BookerGuestOption[],
  guest: BookerGuestOption,
): BookerGuestOption[] {
  const next = options.some((row) => row.id === guest.id)
    ? options.map((row) => (row.id === guest.id ? { ...row, ...guest, label: guest.label || row.label } : row))
    : [...options, guest];
  return next.sort((a, b) => a.label.localeCompare(b.label));
}

/** Second click while the first request is in flight does not run again. */
export function createSubmitLock() {
  let pending = false;
  return async function run<T>(task: () => Promise<T>): Promise<T | 'locked'> {
    if (pending) return 'locked';
    pending = true;
    try {
      return await task();
    } finally {
      pending = false;
    }
  };
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

async function lookupExisting(
  fetchImpl: typeof fetch,
  draft: BookerGuestDraft,
  options: BookerGuestOption[],
): Promise<{ guest: BookerGuestOption; options: BookerGuestOption[] } | null> {
  const local = findDuplicateBookerGuest(options, draft);
  if (local) return { guest: local, options };

  const name = guestComposedFullName({
    firstName: draft.firstName,
    lastName: draft.lastName,
  });
  const urls = [
    draft.email.trim()
      ? `/api/guests?email=${encodeURIComponent(draft.email.trim())}&pageSize=100`
      : '',
    draft.phone.trim()
      ? `/api/guests?phone=${encodeURIComponent(draft.phone.trim())}&pageSize=100`
      : '',
    name ? `/api/guests?q=${encodeURIComponent(name)}&pageSize=100` : '',
  ].filter(Boolean);

  let pool = options;
  for (const url of urls) {
    const res = await fetchImpl(url);
    if (!res.ok) continue;
    pool = upsertMany(pool, bookerGuestsFromPayload(await readJson(res)));
    const remote = findDuplicateBookerGuest(pool, draft);
    if (remote) return { guest: remote, options: upsertBookerGuest(options, remote) };
  }
  return null;
}

function upsertMany(options: BookerGuestOption[], extra: BookerGuestOption[]): BookerGuestOption[] {
  return extra.reduce((acc, row) => upsertBookerGuest(acc, row), options);
}

/**
 * Creates a Guest through POST /api/guests, or returns the existing card when
 * email, phone, or a contact-less name already matches.
 */
export async function createBookerGuest(input: {
  draft: BookerGuestDraft;
  options: BookerGuestOption[];
  fetchImpl?: typeof fetch;
}): Promise<BookerGuestCreateResult> {
  const field = bookerGuestDraftError(input.draft);
  if (field) return { ok: false, field };
  const fetchImpl = input.fetchImpl ?? fetch;
  const existing = await lookupExisting(fetchImpl, input.draft, input.options);
  if (existing) {
    return { ok: true, guest: existing.guest, options: existing.options, duplicate: true };
  }

  const body = bookerGuestCreateBody(input.draft);
  const res = await fetchImpl('/api/guests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await readJson(res);
  if (!res.ok) return { ok: false, error: json };
  const rec = json && typeof json === 'object' ? (json as Record<string, unknown>) : {};
  const id = typeof rec.id === 'string' ? rec.id : '';
  if (!id) return { ok: false, error: json };
  const guest: BookerGuestOption = {
    id,
    label: typeof rec.fullName === 'string' && rec.fullName.trim() ? rec.fullName : body.fullName,
    email: typeof rec.email === 'string' ? rec.email : body.email ?? '',
    phone: typeof rec.phone === 'string' ? rec.phone : body.phone ?? '',
  };
  return { ok: true, guest, options: upsertBookerGuest(input.options, guest), duplicate: false };
}
