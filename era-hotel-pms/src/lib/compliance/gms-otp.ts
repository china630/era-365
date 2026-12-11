import { createHash, randomBytes, randomInt, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';

export const GMS_PHASES = ['AWAITING', 'SENT', 'REGISTERED', 'ERROR'] as const;
export type GmsPhase = (typeof GMS_PHASES)[number];

export const GMS_OTP_TTL_MS = 10 * 60 * 1000;
export const GMS_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
export const GMS_OTP_MAX_ATTEMPTS = 5;

export class GmsFlowError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'GmsFlowError';
    this.code = code;
    this.status = status;
  }
}

export type GmsChallenge = {
  id: string;
  organizationId: string;
  emailNormalized: string;
  codeHash: string;
  expiresAt: number;
  consumedAt: number | null;
  attempts: number;
};

export type GmsSessionRow = {
  id: string;
  organizationId: string;
  emailNormalized: string;
  tokenSeal: string;
  expiresAt: number;
  revokedAt: number | null;
};

export type GmsHistoryEntry = {
  phase: GmsPhase;
  at: number;
  note: string | null;
};

export type GmsRegistrationRow = {
  id: string;
  organizationId: string;
  phase: GmsPhase | null;
  externalRef: string | null;
  history: GmsHistoryEntry[];
};

export interface GmsStore {
  insertChallenge(row: GmsChallenge): Promise<void>;
  findChallenge(id: string, organizationId: string): Promise<GmsChallenge | null>;
  saveChallenge(row: GmsChallenge): Promise<void>;
  revokeSessions(organizationId: string, at: number): Promise<void>;
  insertSession(row: GmsSessionRow): Promise<void>;
  findLatestSession(organizationId: string): Promise<GmsSessionRow | null>;
  findRegistration(id: string, organizationId: string): Promise<GmsRegistrationRow | null>;
  saveRegistration(row: GmsRegistrationRow): Promise<void>;
}

export interface GmsMailer {
  /** Receives the one-time code. Must not log or persist the code. */
  send(to: string, code: string): Promise<void>;
}

export interface GmsSecretBox {
  seal(plain: string): string;
  open(sealed: string): string;
}

export interface GmsPortal {
  submit(sessionToken: string, registrationId: string): Promise<{ externalRef: string }>;
  poll(externalRef: string, now: number): Promise<Exclude<GmsPhase, 'AWAITING'>>;
}

export type GmsDeps = {
  store: GmsStore;
  mailer: GmsMailer;
  box: GmsSecretBox;
  portal: GmsPortal;
  now?: () => number;
  ids?: () => string;
  codeFactory?: () => string;
};

export type GmsPublicSession = {
  active: boolean;
  expiresAt: string | null;
  emailMasked: string | null;
};

export type GmsPublicRegistration = {
  id: string;
  phase: GmsPhase | null;
  externalRef: string | null;
  history: Array<{ phase: GmsPhase; at: string; note: string | null }>;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeHotelMailbox(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 200) {
    throw new GmsFlowError('GMS_EMAIL_INVALID', 'Hotel mailbox is not a valid email');
  }
  return email;
}

export function maskMailbox(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const head = local.slice(0, 1);
  return `${head}***@${domain}`;
}

export function hashOtp(challengeId: string, code: string): string {
  return createHash('sha256').update(`${challengeId}:${code}`).digest('hex');
}

export function otpMatches(challengeId: string, code: string, codeHash: string): boolean {
  const next = hashOtp(challengeId, code);
  const a = Buffer.from(next);
  const b = Buffer.from(codeHash);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function createGmsSecretBox(keyMaterial: string): GmsSecretBox {
  const key = createHash('sha256').update(keyMaterial).digest();
  return {
    seal(plain: string): string {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
    },
    open(sealed: string): string {
      const [ivB, tagB, encB] = sealed.split('.');
      if (!ivB || !tagB || !encB) {
        throw new GmsFlowError('GMS_SESSION_INVALID', 'GMS session cannot be read', 409);
      }
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB, 'base64url'));
      decipher.setAuthTag(Buffer.from(tagB, 'base64url'));
      const plain = Buffer.concat([
        decipher.update(Buffer.from(encB, 'base64url')),
        decipher.final(),
      ]);
      return plain.toString('utf8');
    },
  };
}

/** In-process mock of the GMS portal. Codes leave only through the mailer. */
export function createMockGmsPortal(opts?: {
  now?: () => number;
  registerAfterMs?: number;
  failRegistrationIds?: ReadonlySet<string>;
}): GmsPortal & { sent: Map<string, number> } {
  const registerAfterMs = opts?.registerAfterMs ?? 0;
  const sent = new Map<string, number>();
  return {
    sent,
    async submit(sessionToken: string, registrationId: string) {
      if (!sessionToken) {
        throw new GmsFlowError('GMS_SESSION_INVALID', 'GMS session is missing', 409);
      }
      const externalRef = `mock-gms-${registrationId.slice(0, 8)}-${sent.size + 1}`;
      const at = (opts?.now ?? Date.now)();
      sent.set(externalRef, at);
      if (opts?.failRegistrationIds?.has(registrationId)) {
        sent.set(`${externalRef}:fail`, at);
      }
      return { externalRef };
    },
    async poll(externalRef: string, now: number) {
      const at = sent.get(externalRef);
      if (at == null) return 'ERROR';
      if (sent.has(`${externalRef}:fail`)) return 'ERROR';
      if (now < at + registerAfterMs) return 'SENT';
      return 'REGISTERED';
    },
  };
}

function clock(deps: GmsDeps): number {
  return (deps.now ?? Date.now)();
}

function nextId(deps: GmsDeps): string {
  return (deps.ids ?? (() => randomBytes(16).toString('hex')))();
}

function nextCode(deps: GmsDeps): string {
  if (deps.codeFactory) return deps.codeFactory();
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function toPublicRegistration(row: GmsRegistrationRow): GmsPublicRegistration {
  return {
    id: row.id,
    phase: row.phase,
    externalRef: row.externalRef,
    history: row.history.map((entry) => ({
      phase: entry.phase,
      at: new Date(entry.at).toISOString(),
      note: entry.note,
    })),
  };
}

function pushHistory(row: GmsRegistrationRow, phase: GmsPhase, at: number, note: string) {
  row.phase = phase;
  row.history.push({ phase, at, note });
}

async function requireOpenSession(deps: GmsDeps, organizationId: string, now: number) {
  const session = await deps.store.findLatestSession(organizationId);
  if (!session || session.revokedAt != null || session.expiresAt <= now) {
    throw new GmsFlowError(
      'GMS_SESSION_EXPIRED',
      'GMS session expired. Request a new email code.',
      409,
    );
  }
  let token = '';
  try {
    token = deps.box.open(session.tokenSeal);
  } catch {
    throw new GmsFlowError('GMS_SESSION_INVALID', 'GMS session cannot be read', 409);
  }
  if (!token) {
    throw new GmsFlowError('GMS_SESSION_INVALID', 'GMS session cannot be read', 409);
  }
  return { session, token };
}

export async function requestGmsOtp(
  deps: GmsDeps,
  input: { organizationId: string; email: string },
): Promise<{ challengeId: string; expiresAt: string; emailMasked: string }> {
  const email = normalizeHotelMailbox(input.email);
  const now = clock(deps);
  const id = nextId(deps);
  const code = nextCode(deps);
  const row: GmsChallenge = {
    id,
    organizationId: input.organizationId,
    emailNormalized: email,
    codeHash: hashOtp(id, code),
    expiresAt: now + GMS_OTP_TTL_MS,
    consumedAt: null,
    attempts: 0,
  };
  await deps.store.insertChallenge(row);
  await deps.mailer.send(email, code);
  return {
    challengeId: id,
    expiresAt: new Date(row.expiresAt).toISOString(),
    emailMasked: maskMailbox(email),
  };
}

export async function confirmGmsOtp(
  deps: GmsDeps,
  input: { organizationId: string; challengeId: string; code: string },
): Promise<GmsPublicSession> {
  const now = clock(deps);
  const challenge = await deps.store.findChallenge(input.challengeId, input.organizationId);
  if (!challenge || challenge.consumedAt != null) {
    throw new GmsFlowError('GMS_OTP_INVALID', 'Confirmation code is not valid');
  }
  if (challenge.expiresAt <= now) {
    throw new GmsFlowError('GMS_OTP_EXPIRED', 'Confirmation code expired', 409);
  }
  const code = input.code.trim();
  if (!otpMatches(challenge.id, code, challenge.codeHash)) {
    challenge.attempts += 1;
    if (challenge.attempts >= GMS_OTP_MAX_ATTEMPTS) {
      challenge.consumedAt = now;
    }
    await deps.store.saveChallenge(challenge);
    throw new GmsFlowError('GMS_OTP_INVALID', 'Confirmation code is not valid');
  }
  challenge.consumedAt = now;
  await deps.store.saveChallenge(challenge);
  await deps.store.revokeSessions(input.organizationId, now);
  const token = randomBytes(32).toString('base64url');
  const session: GmsSessionRow = {
    id: nextId(deps),
    organizationId: input.organizationId,
    emailNormalized: challenge.emailNormalized,
    tokenSeal: deps.box.seal(token),
    expiresAt: now + GMS_SESSION_TTL_MS,
    revokedAt: null,
  };
  await deps.store.insertSession(session);
  return {
    active: true,
    expiresAt: new Date(session.expiresAt).toISOString(),
    emailMasked: maskMailbox(challenge.emailNormalized),
  };
}

export async function readGmsSession(
  deps: GmsDeps,
  organizationId: string,
): Promise<GmsPublicSession> {
  const now = clock(deps);
  const session = await deps.store.findLatestSession(organizationId);
  if (!session || session.revokedAt != null || session.expiresAt <= now) {
    return { active: false, expiresAt: null, emailMasked: null };
  }
  return {
    active: true,
    expiresAt: new Date(session.expiresAt).toISOString(),
    emailMasked: maskMailbox(session.emailNormalized),
  };
}

async function loadRegistration(deps: GmsDeps, organizationId: string, registrationId: string) {
  const row = await deps.store.findRegistration(registrationId, organizationId);
  if (!row) throw new GmsFlowError('GMS_REGISTRATION_NOT_FOUND', 'Registration not found', 404);
  return row;
}

export async function submitGmsRegistration(
  deps: GmsDeps,
  input: { organizationId: string; registrationId: string },
): Promise<GmsPublicRegistration> {
  const now = clock(deps);
  const { token } = await requireOpenSession(deps, input.organizationId, now);
  const row = await loadRegistration(deps, input.organizationId, input.registrationId);
  pushHistory(row, 'AWAITING', now, 'queued');
  const result = await deps.portal.submit(token, row.id);
  row.externalRef = result.externalRef;
  pushHistory(row, 'SENT', now + 1, 'sent');
  await deps.store.saveRegistration(row);
  return toPublicRegistration(row);
}

export async function pollGmsRegistration(
  deps: GmsDeps,
  input: { organizationId: string; registrationId: string },
): Promise<GmsPublicRegistration> {
  const now = clock(deps);
  await requireOpenSession(deps, input.organizationId, now);
  const row = await loadRegistration(deps, input.organizationId, input.registrationId);
  if (!row.externalRef || !row.phase || row.phase === 'AWAITING') {
    return toPublicRegistration(row);
  }
  if (row.phase === 'REGISTERED') return toPublicRegistration(row);
  const next = await deps.portal.poll(row.externalRef, now);
  if (next !== row.phase) {
    pushHistory(row, next, now, next === 'REGISTERED' ? 'registered' : next === 'ERROR' ? 'portal error' : 'sent');
    await deps.store.saveRegistration(row);
  }
  return toPublicRegistration(row);
}

export async function resendGmsRegistration(
  deps: GmsDeps,
  input: { organizationId: string; registrationId: string },
): Promise<GmsPublicRegistration> {
  const row = await loadRegistration(deps, input.organizationId, input.registrationId);
  if (row.phase === 'REGISTERED') {
    throw new GmsFlowError('GMS_ALREADY_REGISTERED', 'Guest is already registered', 409);
  }
  return submitGmsRegistration(deps, input);
}

export class MemoryGmsStore implements GmsStore {
  challenges: GmsChallenge[] = [];
  sessions: GmsSessionRow[] = [];
  registrations = new Map<string, GmsRegistrationRow>();

  async insertChallenge(row: GmsChallenge): Promise<void> {
    this.challenges.push({ ...row });
  }

  async findChallenge(id: string, organizationId: string): Promise<GmsChallenge | null> {
    return this.challenges.find((row) => row.id === id && row.organizationId === organizationId) ?? null;
  }

  async saveChallenge(row: GmsChallenge): Promise<void> {
    const idx = this.challenges.findIndex((item) => item.id === row.id);
    if (idx >= 0) this.challenges[idx] = { ...row };
  }

  async revokeSessions(organizationId: string, at: number): Promise<void> {
    for (const session of this.sessions) {
      if (session.organizationId === organizationId && session.revokedAt == null) {
        session.revokedAt = at;
      }
    }
  }

  async insertSession(row: GmsSessionRow): Promise<void> {
    this.sessions.push({ ...row });
  }

  async findLatestSession(organizationId: string): Promise<GmsSessionRow | null> {
    const rows = this.sessions.filter((row) => row.organizationId === organizationId);
    return rows.length ? rows[rows.length - 1]! : null;
  }

  async findRegistration(id: string, organizationId: string): Promise<GmsRegistrationRow | null> {
    const row = this.registrations.get(id);
    if (!row || row.organizationId !== organizationId) return null;
    return row;
  }

  async saveRegistration(row: GmsRegistrationRow): Promise<void> {
    this.registrations.set(row.id, {
      ...row,
      history: row.history.map((entry) => ({ ...entry })),
    });
  }
}
