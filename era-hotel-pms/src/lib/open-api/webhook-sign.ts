import { createHmac } from 'node:crypto';

export const WEBHOOK_MAX_ATTEMPTS = 8;

/** Canonical string is `${timestamp}.${rawBody}`. Header value is `sha256=<hex>`. */
export function signWebhookBody(secret: string, timestamp: string, body: string): string {
  const hex = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return `sha256=${hex}`;
}

export function webhookBackoffMs(attemptsAfterFailure: number): number {
  const step = Math.max(1, attemptsAfterFailure);
  return Math.min(6 * 60 * 60 * 1000, 15_000 * 2 ** (step - 1));
}

export function nextDeliveryDecision(input: {
  ok: boolean;
  attempts: number;
  now: Date;
}): { status: 'DELIVERED' | 'FAILED' | 'DEAD'; nextAttemptAt: Date; deliveredAt: Date | null } {
  if (input.ok) {
    return { status: 'DELIVERED', nextAttemptAt: input.now, deliveredAt: input.now };
  }
  if (input.attempts >= WEBHOOK_MAX_ATTEMPTS) {
    return { status: 'DEAD', nextAttemptAt: input.now, deliveredAt: null };
  }
  return {
    status: 'FAILED',
    nextAttemptAt: new Date(input.now.getTime() + webhookBackoffMs(input.attempts)),
    deliveredAt: null,
  };
}

export function clipResponseSnippet(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 400);
}
