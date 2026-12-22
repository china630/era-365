/** Serialize OmniCashier calls per endpoint — one cash register, one in-flight op. */
const tails = new Map<string, Promise<void>>();

export async function withOmnitechEndpointLock<T>(
  endpoint: string,
  fn: () => Promise<T>,
): Promise<T> {
  const key = endpoint.trim();
  const prev = tails.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  tails.set(
    key,
    prev.then(() => current).catch(() => current),
  );
  await prev.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
    if (tails.get(key) === current) tails.delete(key);
  }
}

export function resetOmnitechEndpointLocksForTests(): void {
  tails.clear();
}
