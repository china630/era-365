/** Per-access-token sid revocation (current-device logout). Replace with Redis for multi-instance pools. */

const revoked = new Map<string, number>();

function purgeExpired(now = Date.now()): void {
  for (const [sid, exp] of revoked) {
    if (exp <= now) revoked.delete(sid);
  }
}

export function revokeStaffSessionSid(sid: string, expiresAtMs: number): void {
  const id = sid.trim();
  if (!id) return;
  purgeExpired();
  revoked.set(id, expiresAtMs);
}

export function isStaffSessionSidRevoked(sid: string | undefined | null): boolean {
  const id = sid?.trim();
  if (!id) return false;
  purgeExpired();
  const exp = revoked.get(id);
  if (exp == null) return false;
  if (exp <= Date.now()) {
    revoked.delete(id);
    return false;
  }
  return true;
}

/** Test helper */
export function clearStaffSessionRevocationsForTests(): void {
  revoked.clear();
}