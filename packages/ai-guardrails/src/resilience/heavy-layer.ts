export type HeavyLayerOptions = {
  timeoutMs: number;
  retryBudgetMs: number;
};

export type HeavyLayerOutcome<T> =
  | { ok: true; value: T; attempts: number; elapsedMs: number }
  | { ok: false; error: Error; attempts: number; elapsedMs: number };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithTimeout<T>(fn: () => Promise<T>, timeoutMs: number): Promise<T> {
  if (timeoutMs <= 0) throw new Error("heavy_layer_timeout");
  return await Promise.race([
    fn(),
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error("heavy_layer_timeout")), timeoutMs);
    }),
  ]);
}

/** One fast retry; total elapsed must stay within retryBudgetMs (ADR §10.2). */
export async function callHeavyLayer<T>(
  fn: () => Promise<T>,
  options: HeavyLayerOptions,
): Promise<HeavyLayerOutcome<T>> {
  const started = Date.now();
  let attempts = 0;
  const budget = options.retryBudgetMs;

  const attempt = async (timeoutMs: number): Promise<T> => {
    attempts += 1;
    const remaining = budget - (Date.now() - started);
    const capped = Math.min(timeoutMs, Math.max(remaining, 0));
    return runWithTimeout(fn, capped);
  };

  try {
    const firstTimeout = Math.min(options.timeoutMs, budget);
    const value = await attempt(firstTimeout);
    return { ok: true, value, attempts, elapsedMs: Date.now() - started };
  } catch (firstErr) {
    const elapsed = Date.now() - started;
    const remaining = budget - elapsed;
    if (remaining <= 0) {
      return {
        ok: false,
        error: firstErr instanceof Error ? firstErr : new Error(String(firstErr)),
        attempts,
        elapsedMs: elapsed,
      };
    }
    await sleep(Math.min(remaining, 50));
    try {
      const value = await attempt(Math.min(options.timeoutMs, remaining));
      return { ok: true, value, attempts, elapsedMs: Date.now() - started };
    } catch (retryErr) {
      return {
        ok: false,
        error: retryErr instanceof Error ? retryErr : new Error(String(retryErr)),
        attempts,
        elapsedMs: Date.now() - started,
      };
    }
  }
}