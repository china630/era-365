import { funnelFromPortalCode } from '@/lib/migration/ereg-funnel';
import { registrationDeadline } from '@/lib/migration/ereg-deadline';
import { normalizeDeskPolicy } from '@/lib/migration/ereg-settings';
import {
  httpPortalListClient,
  parseBildiris,
  parsePortalIndexHtml,
  portalStatusFromLabel,
  type EregTransport,
} from '@/lib/migration/ereg-list-html';
import {
  FIXTURE_DETAIL_HTML,
  FIXTURE_INDEX_HTML,
  FIXTURE_LOGIN_HTML,
  fixturePortalListClient,
} from '@/lib/migration/ereg-list-fixture';
import { diffPortalList, pollPortalList } from '@/lib/migration/ereg-poller';
import { queueMembership, queueTabFor } from '@/lib/migration/ereg-queue-policy';

describe('migration queue tabs and filter', () => {
  it('maps portal codes onto the existing funnel and the five desk tabs', () => {
    expect(funnelFromPortalCode(3, 'TO_SEND')).toBe('SUBMITTED');
    expect(funnelFromPortalCode(2, 'SUBMITTED')).toBe('SUBMITTED');
    expect(queueTabFor('TO_SEND', null)).toBe('new');
    expect(queueTabFor(null, null)).toBe('new');
    expect(queueTabFor('SUBMITTED', 3)).toBe('waiting');
    expect(queueTabFor('SUBMITTED', 2)).toBe('waiting');
    expect(queueTabFor('ACTIVE', 1)).toBe('confirmed');
    expect(queueTabFor('NEEDS_TERMINATION', 1)).toBe('confirmed');
    expect(queueTabFor('NEEDS_TERMINATION', 3)).toBe('waiting');
    expect(queueTabFor('REJECTED', 4)).toBe('rejected');
    expect(queueTabFor('TERMINATED', 10)).toBe('archive');
    expect(queueTabFor('CANCELLED', 7)).toBe('archive');
    expect(queueTabFor('ACTIVE', 0)).toBe('archive');
    expect(portalStatusFromLabel('Aktiv deyil')).toBe(0);
    expect(portalStatusFromLabel('Gözlənilir')).toBe(2);
    expect(portalStatusFromLabel('Yeni')).toBe(3);
    expect(portalStatusFromLabel('İmtina edilib')).toBe(4);
    expect(portalStatusFromLabel('Ləğv edilib')).toBe(7);
    expect(portalStatusFromLabel('Bitirilib')).toBe(10);
    expect(portalStatusFromLabel('Aktiv')).toBe(1);
  });

  it('keeps in-house non-AZE guests and shows a missing scan', () => {
    expect(queueMembership({
      inHouse: true,
      needsTermination: false,
      guestNationality: 'AZ',
      documents: [{ docType: 'PASSPORT', nationality: 'AZE' }],
      scanCount: 1,
    }).include).toBe(false);

    const foreign = queueMembership({
      inHouse: true,
      needsTermination: false,
      guestNationality: 'TR',
      documents: [{ docType: 'PASSPORT', nationality: 'TUR' }],
      scanCount: 0,
    });
    expect(foreign).toMatchObject({ include: true, missingPassportScan: true, nationalityAlpha3: 'TUR' });

    expect(queueMembership({
      inHouse: false,
      needsTermination: false,
      guestNationality: 'DE',
      documents: [],
      scanCount: 1,
    }).include).toBe(false);

    expect(queueMembership({
      inHouse: false,
      needsTermination: true,
      guestNationality: 'DEU',
      documents: [],
      scanCount: 1,
    }).include).toBe(true);

    expect(queueMembership({
      inHouse: true,
      needsTermination: false,
      guestNationality: null,
      documents: [],
      scanCount: 0,
    })).toMatchObject({ include: true, missingPassportScan: true, nationalityAlpha3: null });
  });
});

describe('registration deadline', () => {
  it('defaults to 15 calendar days and can count working days with holidays', () => {
    const policy = normalizeDeskPolicy(undefined, null);
    expect(policy).toMatchObject({
      registrationDeadlineDays: 15,
      registrationDeadlineKind: 'CALENDAR',
      pollIntervalMinutes: 15,
      portalPageSize: 20,
    });
    const calendar = registrationDeadline({
      anchorYmd: '2026-12-01',
      todayYmd: '2026-12-10',
      days: policy.registrationDeadlineDays,
      kind: 'calendar',
    });
    expect(calendar).toMatchObject({ dueYmd: '2026-12-16', daysLeft: 6, overdue: false });
    expect(registrationDeadline({
      anchorYmd: '2026-12-01',
      todayYmd: '2026-12-20',
      days: 15,
      kind: 'calendar',
    }).overdue).toBe(true);

    const plain = registrationDeadline({
      anchorYmd: '2026-12-04',
      todayYmd: '2026-12-04',
      days: 5,
      kind: 'working',
      workingDays: null,
    });
    expect(plain.dueYmd).toBe('2026-12-11');
    expect(plain.usedFallbackCalendar).toBe(true);

    const holiday = new Map<string, boolean>([
      ['2026-12-05', false],
      ['2026-12-06', false],
      ['2026-12-07', false],
      ['2026-12-08', true],
      ['2026-12-09', true],
      ['2026-12-10', true],
      ['2026-12-11', true],
      ['2026-12-12', false],
      ['2026-12-13', false],
      ['2026-12-14', true],
    ]);
    const moved = registrationDeadline({
      anchorYmd: '2026-12-04',
      todayYmd: '2026-12-08',
      days: 5,
      kind: 'working',
      workingDays: holiday,
    });
    expect(moved.dueYmd).toBe('2026-12-14');
    expect(moved.daysLeft).toBe(4);
    expect(moved.usedFallbackCalendar).toBe(false);
  });
});

describe('portal list poll', () => {
  it('parses the list, the Bildiriş line, and writes a history row only when the status changes', async () => {
    const rows = parsePortalIndexHtml(FIXTURE_INDEX_HTML);
    expect(rows.map((row) => row.statusCode)).toEqual([4, 3, 1]);
    expect(rows[1]?.validDays).toBe(12);
    expect(rows[2]?.validUntil).toBe('2027-03-15');
    expect(rows[2]?.checkoutDate).toBe('04-12-2026');
    expect(parseBildiris(FIXTURE_DETAIL_HTML)).toBe('sənəd şəkli oxunmur');

    const client = fixturePortalListClient();
    const outcome = await pollPortalList({
      now: new Date('2026-12-16T08:00:00.000Z'),
      windowOpen: true,
      signedIn: true,
      lastPollAt: null,
      intervalMinutes: 15,
      force: false,
      pageSize: 20,
      client,
      locals: [{
        id: 'reg-1',
        eregStatus: 'SUBMITTED',
        portalStatusCode: 3,
        portalAppNumber: 'APP-100',
        portalRegistrationId: 'REG-1',
        documentNumber: 'P1234567',
        rejectionReason: null,
      }],
    });
    expect(client.calls).toEqual(['GET /Main/Index', 'GET /Main/Details?appNumber=APP-100']);
    expect(outcome.kind).toBe('polled');
    if (outcome.kind !== 'polled') return;
    expect(outcome.changes).toEqual([
      expect.objectContaining({
        registrationId: 'reg-1',
        fromStatus: 'SUBMITTED',
        toStatus: 'REJECTED',
        fromPortalCode: 3,
        toPortalCode: 4,
        rejectionReason: 'sənəd şəkli oxunmur',
      }),
    ]);
    expect(outcome.unmatched).toBe(2);

    const again = diffPortalList({
      locals: [{
        id: 'reg-1',
        eregStatus: 'REJECTED',
        portalStatusCode: 4,
        portalAppNumber: 'APP-100',
        portalRegistrationId: 'REG-1',
        documentNumber: 'P1234567',
        rejectionReason: 'sənəd şəkli oxunmur',
      }],
      rows: parsePortalIndexHtml(FIXTURE_INDEX_HTML).map((row) =>
        row.appNumber === 'APP-100' ? { ...row, notice: 'sənəd şəkli oxunmur' } : row,
      ),
      seenAt: '2026-12-16T08:05:00.000Z',
      detailNoticeByApp: new Map([['APP-100', 'sənəd şəkli oxunmur']]),
    });
    expect(again.changes).toEqual([]);
  });

  it('does not call the portal outside hours, without a session, or to sign in', async () => {
    const client = fixturePortalListClient();
    const closed = await pollPortalList({
      now: new Date('2026-12-16T08:00:00.000Z'),
      windowOpen: false,
      signedIn: true,
      lastPollAt: null,
      intervalMinutes: 15,
      force: true,
      pageSize: 20,
      client,
      locals: [],
    });
    expect(closed).toMatchObject({ kind: 'skipped', reason: 'outside-window' });
    const expired = await pollPortalList({
      now: new Date('2026-12-16T08:00:00.000Z'),
      windowOpen: true,
      signedIn: false,
      lastPollAt: null,
      intervalMinutes: 15,
      force: true,
      pageSize: 20,
      client,
      locals: [],
    });
    expect(expired).toMatchObject({ kind: 'skipped', reason: 'session-expired' });
    expect(client.calls).toEqual([]);

    const sent: string[] = [];
    const transport: EregTransport = {
      async send(input) {
        sent.push(`${input.method} ${input.url}`);
        return { status: 200, headers: {}, body: FIXTURE_LOGIN_HTML };
      },
    };
    const http = httpPortalListClient(transport, 'https://portal.test', 'cookie=1');
    const page = await http.fetchIndex({ page: 1, pageSize: 20 });
    expect(page).toEqual({ ok: false, reason: 'session-expired' });
    expect(sent).toEqual(['GET https://portal.test/Main/Index?page=1&pageSize=20']);
  });
});
