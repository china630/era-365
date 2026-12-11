import { PrismaClient } from '@prisma/client';
import { drainAriQueueAllDue } from '@/lib/channel/channel-ari-drain-schedule';
import { drainAriQueueForOrg } from '@/lib/channel/channel-ari-queue.service';

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(),
}));

jest.mock('@/lib/channel/channel-ari-queue.service', () => ({
  drainAriQueueForOrg: jest.fn(),
}));

const findMany = jest.fn();

describe('in-process ARI drain timer', () => {
  beforeEach(() => {
    findMany.mockReset();
    (PrismaClient as unknown as jest.Mock).mockImplementation(() => ({
      channelAriJob: { findMany },
    }));
    (drainAriQueueForOrg as jest.Mock).mockReset();
  });

  it('does not overlap a drain that is still running', async () => {
    findMany.mockResolvedValue([{ organizationId: 'org-1' }]);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    (drainAriQueueForOrg as jest.Mock).mockImplementation(() => gate.then(() => ({ drained: 1 })));

    const first = drainAriQueueAllDue();
    await Promise.resolve();
    const second = await drainAriQueueAllDue();
    expect(second).toBe(0);
    release();
    await expect(first).resolves.toBe(1);
    expect(drainAriQueueForOrg).toHaveBeenCalledTimes(1);
  });
});
