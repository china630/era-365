import { prisma } from '@/lib/prisma';
import { attemptWebhookDelivery } from './deliver';

export async function drainHotelWebhooksForOrg(limit = 25): Promise<{
  drained: number;
  delivered: number;
  failed: number;
  dead: number;
}> {
  const due = await prisma.hotelWebhookDelivery.findMany({
    where: {
      status: { in: ['PENDING', 'FAILED'] },
      nextAttemptAt: { lte: new Date() },
      endpoint: { isActive: true },
    },
    orderBy: { nextAttemptAt: 'asc' },
    take: limit,
    include: {
      endpoint: {
        select: { id: true, url: true, secretEncrypted: true, isActive: true },
      },
    },
  });
  let delivered = 0;
  let failed = 0;
  let dead = 0;
  for (const row of due) {
    const result = await attemptWebhookDelivery(row);
    await prisma.hotelWebhookDelivery.update({
      where: { id: row.id },
      data: {
        status: result.status,
        attempts: result.attempts,
        nextAttemptAt: result.nextAttemptAt,
        httpStatus: result.httpStatus,
        responseSnippet: result.responseSnippet,
        lastError: result.lastError,
        deliveredAt: result.deliveredAt,
      },
    });
    if (result.status === 'DELIVERED') delivered += 1;
    else if (result.status === 'DEAD') dead += 1;
    else failed += 1;
  }
  return { drained: due.length, delivered, failed, dead };
}
