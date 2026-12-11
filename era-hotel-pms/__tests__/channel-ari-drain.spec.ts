import { ARI_MAX_ATTEMPTS, ariBackoffMs, drainAriQueueForOrg } from '@/lib/channel/channel-ari-queue.service';

const update = jest.fn();
const findMany = jest.fn();
const postAvailability = jest.fn();
const logSyncError = jest.fn();

jest.mock('@/lib/prisma', () => ({
  prisma: {
    channelAriJob: {
      updateMany: jest.fn(async () => ({ count: 0 })),
      findMany: (...args: unknown[]) => findMany(...args),
      update: (...args: unknown[]) => update(...args),
      count: jest.fn(),
    },
  },
}));

jest.mock('@/lib/request-organization', () => ({
  requestOrganizationId: () => 'org-1',
  enterRequestTenant: jest.fn(),
}));

jest.mock('@/lib/channel/channel-manager-binding.service', () => ({
  getChannelManagerBinding: jest.fn(async () => ({
    provider: 'channex',
    channexPropertyId: '716305c4-561a-4561-a187-7f5b8aeb5920',
    live: false,
  })),
}));

jest.mock('@era/satellite-kit', () => ({
  fetchChannexClientConfig: jest.fn(async () => ({ hasApiKey: true })),
}));

jest.mock('@/lib/channel/channex-api', () => ({
  allowAriForBinding: jest.fn(() => 'ok'),
  isChannexUuid: () => true,
  postAvailability: (...args: unknown[]) => postAvailability(...args),
  postRestrictions: jest.fn(),
  CHANNEX_AVAIL_CALLS_PER_MIN: 10,
  CHANNEX_RESTRICTION_CALLS_PER_MIN: 10,
}));

jest.mock('@/lib/services/channel.service', () => ({
  logSyncError: (...args: unknown[]) => logSyncError(...args),
}));

const ROOM = '994d1375-dbbd-4072-8724-b2ab32ce781b';

function job(attempts: number) {
  return {
    id: 'job-1',
    kind: 'AVAILABILITY',
    attempts,
    payloadJson: JSON.stringify({
      rows: [{ date: '2026-09-21', otaRoomCode: ROOM, available: 2 }],
    }),
  };
}

describe('ARI drain retry', () => {
  beforeEach(() => {
    update.mockReset();
    findMany.mockReset();
    postAvailability.mockReset();
    logSyncError.mockReset();
    update.mockResolvedValue({});
    logSyncError.mockResolvedValue({ id: 'err-1' });
  });

  it('backs off on a network error and uses the post-increment attempt', async () => {
    expect(ariBackoffMs(1)).toBe(30_000);
    expect(ariBackoffMs(2)).toBe(60_000);
    findMany.mockResolvedValueOnce([job(1)]);
    postAvailability.mockRejectedValueOnce(new Error('ECONNRESET'));

    await drainAriQueueForOrg('org-1');

    const failure = update.mock.calls.map((c) => c[0]).find((c) => c.data?.status === 'PENDING');
    expect(failure.data.lastError).toBe('ECONNRESET');
    expect(failure.data.notBefore.getTime()).toBeGreaterThan(Date.now() + 45_000);
    expect(logSyncError).not.toHaveBeenCalled();
  });

  it('marks FAILED and journals the error once attempts reach the max', async () => {
    findMany.mockResolvedValueOnce([job(ARI_MAX_ATTEMPTS - 1)]);
    postAvailability.mockRejectedValueOnce(new Error('ECONNRESET'));

    await drainAriQueueForOrg('org-1');

    const failure = update.mock.calls.map((c) => c[0]).find((c) => c.data?.status === 'FAILED');
    expect(failure).toBeTruthy();
    expect(logSyncError).toHaveBeenCalledWith(
      expect.objectContaining({
        otaReference: 'job-1',
        errorMessage: expect.stringContaining('ECONNRESET'),
      }),
    );
  });

  it('fails a non-OK Channex response on the post-increment count', async () => {
    findMany.mockResolvedValueOnce([job(ARI_MAX_ATTEMPTS - 1)]);
    postAvailability.mockResolvedValueOnce({ ok: false, status: 500, text: 'boom' });

    await drainAriQueueForOrg('org-1');

    const failure = update.mock.calls.map((c) => c[0]).find((c) => c.data?.status === 'FAILED');
    expect(failure.data.lastError).toContain('500');
    expect(logSyncError).toHaveBeenCalled();
  });
});
