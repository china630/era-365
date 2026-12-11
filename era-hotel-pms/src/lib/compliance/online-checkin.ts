import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const ONLINE_CHECKIN_MODULE = 'hotel_online_checkin';
export const ONLINE_CHECKIN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type OnlineCheckInPhase = 'NONE' | 'AWAITING' | 'COMPLETED';

export class OnlineCheckInError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'OnlineCheckInError';
    this.code = code;
    this.status = status;
  }
}

export function assertOnlineCheckInEnabled(enabled: boolean): void {
  if (!enabled) {
    throw new OnlineCheckInError(
      'ONLINE_CHECKIN_DISABLED',
      'Online check-in is turned off for this hotel',
      403,
    );
  }
}

/** Public routes use 404 so a disabled module does not confirm that a stay exists. */
export function onlineCheckInHidden(): never {
  throw new OnlineCheckInError('ONLINE_CHECKIN_NOT_FOUND', 'Check-in link was not found', 404);
}

export type DocumentMeta = {
  fileName: string;
  mimeType: string;
  byteLength: number;
};

const META_KEYS = new Set(['fileName', 'mimeType', 'byteLength']);

export function parseDocumentMeta(input: unknown): DocumentMeta | null {
  if (input == null) return null;
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new OnlineCheckInError('ONLINE_CHECKIN_DOCUMENT', 'Document upload must be metadata only', 400);
  }
  const record = input as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!META_KEYS.has(key)) {
      throw new OnlineCheckInError(
        'ONLINE_CHECKIN_DOCUMENT',
        'Document upload must be metadata only',
        400,
      );
    }
  }
  const fileName = typeof record.fileName === 'string' ? record.fileName.trim() : '';
  const mimeType = typeof record.mimeType === 'string' ? record.mimeType.trim() : '';
  const byteLength = record.byteLength;
  if (!fileName || fileName.length > 120 || !mimeType || mimeType.length > 80) {
    throw new OnlineCheckInError('ONLINE_CHECKIN_DOCUMENT', 'Document metadata is incomplete', 400);
  }
  if (typeof byteLength !== 'number' || !Number.isInteger(byteLength) || byteLength < 0 || byteLength > 10_000_000) {
    throw new OnlineCheckInError('ONLINE_CHECKIN_DOCUMENT', 'Document metadata is incomplete', 400);
  }
  return { fileName, mimeType, byteLength };
}

export type PreArrivalInput = {
  documentType: string;
  documentNumber: string;
  birthDate: string;
  citizenship: string;
  arrivalTime: string;
  rulesAccepted: boolean;
  documentMeta?: unknown;
};

export type NormalizedPreArrival = {
  documentType: string;
  documentNumber: string;
  documentLast4: string;
  birthDate: string;
  citizenship: string;
  arrivalTime: string;
  rulesAcceptedAt: number;
  documentMeta: DocumentMeta | null;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function normalizePreArrival(input: PreArrivalInput, now: number): NormalizedPreArrival {
  if (input.rulesAccepted !== true) {
    throw new OnlineCheckInError('ONLINE_CHECKIN_RULES', 'House rules must be accepted', 400);
  }
  const documentType = input.documentType.trim().toUpperCase();
  const documentNumber = input.documentNumber.trim();
  const citizenship = input.citizenship.trim().toUpperCase();
  const birthDate = input.birthDate.trim();
  const arrivalTime = input.arrivalTime.trim();
  if (!['PASSPORT', 'ID'].includes(documentType)) {
    throw new OnlineCheckInError('ONLINE_CHECKIN_DOCUMENT', 'Document type must be PASSPORT or ID', 400);
  }
  if (documentNumber.length < 4 || documentNumber.length > 32) {
    throw new OnlineCheckInError('ONLINE_CHECKIN_DOCUMENT', 'Document number is invalid', 400);
  }
  if (!/^[A-Z]{2,3}$/.test(citizenship)) {
    throw new OnlineCheckInError('ONLINE_CHECKIN_CITIZENSHIP', 'Citizenship code is invalid', 400);
  }
  if (!DATE_RE.test(birthDate)) {
    throw new OnlineCheckInError('ONLINE_CHECKIN_BIRTH_DATE', 'Birth date is invalid', 400);
  }
  if (!TIME_RE.test(arrivalTime)) {
    throw new OnlineCheckInError('ONLINE_CHECKIN_ARRIVAL', 'Arrival time is invalid', 400);
  }
  return {
    documentType,
    documentNumber,
    documentLast4: documentNumber.slice(-4),
    birthDate,
    citizenship,
    arrivalTime,
    rulesAcceptedAt: now,
    documentMeta: parseDocumentMeta(input.documentMeta),
  };
}

export type GuestAutofill = {
  nationality: string;
  birthDate: string;
  documentType: string;
  documentNumber: string;
};

export function guestAutofillFromSubmission(input: NormalizedPreArrival): GuestAutofill {
  return {
    nationality: input.citizenship,
    birthDate: input.birthDate,
    documentType: input.documentType,
    documentNumber: input.documentNumber,
  };
}

export function hashCheckInToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

type TokenPayload = {
  o: string;
  i: string;
  e: number;
};

function b64url(buf: Buffer): string {
  return buf.toString('base64url');
}

export function signCheckInToken(payload: TokenPayload, key: string): string {
  const body = b64url(Buffer.from(JSON.stringify(payload)));
  const sig = createHmac('sha256', key).update(body).digest();
  return `v1.${body}.${b64url(sig)}`;
}

export function readCheckInToken(
  token: string,
  key: string,
  now: number,
): { organizationId: string; inviteId: string; expiresAt: number } | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;
  const body = parts[1]!;
  const sig = parts[2]!;
  const expected = b64url(createHmac('sha256', key).update(body).digest());
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let parsed: TokenPayload;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed.o !== 'string' || typeof parsed.i !== 'string' || typeof parsed.e !== 'number') {
    return null;
  }
  if (parsed.e <= now) return null;
  return { organizationId: parsed.o, inviteId: parsed.i, expiresAt: parsed.e };
}

export function issueCheckInToken(input: {
  organizationId: string;
  inviteId: string;
  expiresAt: number;
  key: string;
}): string {
  return signCheckInToken(
    { o: input.organizationId, i: input.inviteId, e: input.expiresAt },
    input.key,
  );
}

export function newInviteId(): string {
  return randomBytes(16).toString('hex');
}

export type OnlineCheckInPublicView = {
  reservationId: string;
  status: 'AWAITING' | 'COMPLETED';
  citizenship: string | null;
  arrivalTime: string | null;
  documentLast4: string | null;
};

export function publicSubmissionView(input: {
  reservationId: string;
  status: 'AWAITING' | 'COMPLETED';
  citizenship?: string | null;
  arrivalTime?: string | null;
  documentLast4?: string | null;
}): OnlineCheckInPublicView {
  return {
    reservationId: input.reservationId,
    status: input.status,
    citizenship: input.citizenship ?? null,
    arrivalTime: input.arrivalTime ?? null,
    documentLast4: input.documentLast4 ?? null,
  };
}
