import {
  bookerGuestCreateBody,
  bookerGuestDraftError,
  bookerGuestsFromPayload,
  createBookerGuest,
  createSubmitLock,
  findDuplicateBookerGuest,
  splitQueryName,
  type BookerGuestOption,
} from '@/lib/booker-guest-quick-create';

const EXISTING: BookerGuestOption = {
  id: 'guest-1',
  label: 'Ada Aliyeva',
  email: 'ada@example.test',
  phone: '+994501112233',
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('booker guest quick create', () => {
  it('requires first and last name and rejects a broken email', () => {
    expect(bookerGuestDraftError({ firstName: '', lastName: 'Aliyeva', phone: '', email: '' })).toBe(
      'firstName',
    );
    expect(bookerGuestDraftError({ firstName: 'Ada', lastName: ' ', phone: '', email: '' })).toBe('lastName');
    expect(
      bookerGuestDraftError({ firstName: 'Ada', lastName: 'Aliyeva', phone: '', email: 'not-an-email' }),
    ).toBe('email');
    expect(
      bookerGuestDraftError({ firstName: 'Ada', lastName: 'Aliyeva', phone: '', email: '' }),
    ).toBeNull();
  });

  it('builds the guest create body from the minimum fields', () => {
    expect(
      bookerGuestCreateBody({
        firstName: ' Ada ',
        lastName: ' Aliyeva ',
        phone: ' +994501112233 ',
        email: ' ada@example.test ',
      }),
    ).toEqual({
      fullName: 'Ada Aliyeva',
      firstName: 'Ada',
      lastName: 'Aliyeva',
      phone: '+994501112233',
      email: 'ada@example.test',
      nationality: 'AZ',
    });
  });

  it('splits a combobox query into a name', () => {
    expect(splitQueryName('  Ada Aliyeva qizi ')).toEqual({
      firstName: 'Ada',
      lastName: 'Aliyeva qizi',
    });
  });

  it('reads guests from a paginated list and matches email, phone, or a bare name', () => {
    const options = bookerGuestsFromPayload({
      items: [EXISTING, { id: 'guest-2', fullName: 'No Contact' }],
      total: 2,
    });
    expect(options).toHaveLength(2);
    expect(
      findDuplicateBookerGuest(options, {
        firstName: 'Other',
        lastName: 'Person',
        phone: '',
        email: 'ADA@example.test',
      })?.id,
    ).toBe('guest-1');
    expect(
      findDuplicateBookerGuest(options, {
        firstName: 'Other',
        lastName: 'Person',
        phone: '050 111 22 33',
        email: '',
      })?.id,
    ).toBe('guest-1');
    expect(
      findDuplicateBookerGuest(options, {
        firstName: 'No',
        lastName: 'Contact',
        phone: '',
        email: '',
      })?.id,
    ).toBe('guest-2');
    expect(
      findDuplicateBookerGuest(options, {
        firstName: 'Ada',
        lastName: 'Aliyeva',
        phone: '0509998877',
        email: 'other@example.test',
      }),
    ).toBeNull();
  });

  it('selects an existing guest instead of posting a duplicate', async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (String(url).includes('email=')) {
        return jsonResponse({
          items: [{ id: EXISTING.id, fullName: EXISTING.label, email: EXISTING.email, phone: EXISTING.phone }],
          total: 1,
        });
      }
      throw new Error(`unexpected ${url}`);
    });
    const result = await createBookerGuest({
      draft: { firstName: 'Ada', lastName: 'Aliyeva', phone: '', email: 'ada@example.test' },
      options: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({
      ok: true,
      duplicate: true,
      guest: EXISTING,
      options: [EXISTING],
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).not.toContain('POST');
  });

  it('posts a new guest and keeps the created id', async () => {
    const fetchImpl = jest.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return jsonResponse({ id: 'guest-new', fullName: 'Leyla Mammadova', email: null, phone: null }, 201);
      }
      return jsonResponse({ items: [], total: 0 });
    });
    const result = await createBookerGuest({
      draft: { firstName: 'Leyla', lastName: 'Mammadova', phone: '', email: '' },
      options: [EXISTING],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.duplicate).toBe(false);
    expect(result.guest.id).toBe('guest-new');
    expect(result.options.map((row) => row.id).sort()).toEqual(['guest-1', 'guest-new']);
    const post = fetchImpl.mock.calls.find((call) => call[1]?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual(
      expect.objectContaining({ firstName: 'Leyla', lastName: 'Mammadova', fullName: 'Leyla Mammadova' }),
    );
  });

  it('returns the API error and does not invent a guest', async () => {
    const fetchImpl = jest.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return jsonResponse({ error: 'Guest create failed' }, 400);
      return jsonResponse({ items: [], total: 0 });
    });
    const result = await createBookerGuest({
      draft: { firstName: 'Leyla', lastName: 'Mammadova', phone: '', email: '' },
      options: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: false, error: { error: 'Guest create failed' } });
  });

  it('ignores a second submit while the first is still running', async () => {
    const lock = createSubmitLock();
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = lock(async () => {
      await gate;
      return 'first';
    });
    const second = await lock(async () => 'second');
    expect(second).toBe('locked');
    release?.();
    await expect(first).resolves.toBe('first');
  });
});
