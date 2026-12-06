import { BadRequestException, ConflictException } from "@nestjs/common";
import { WorkforceEmploymentStatus } from "@era365/database";
import {
  hashStaffPin,
  isStaffPinHash,
  validateNewStaffPin,
  verifyStaffPin,
} from "@era/satellite-kit";

const LOGIN_RE = /^[a-z0-9][a-z0-9.-]{0,63}$/;

type LoginLookupClient = {
  workforceEmployment: {
    findFirst: (args: {
      where: {
        organizationId: string;
        status: typeof WorkforceEmploymentStatus.ACTIVE;
        satelliteStaffLogin: {
          equals: string;
          mode: "insensitive";
        };
        id?: { not: string };
      };
    }) => Promise<{ id: string } | null>;
  };
};

export async function assertSatelliteLoginAvailable(
  prisma: LoginLookupClient,
  organizationId: string,
  login: string,
  excludeEmploymentId?: string,
): Promise<void> {
  const normalized = login.trim().toLowerCase();
  if (!normalized) return;
  const taken = await prisma.workforceEmployment.findFirst({
    where: {
      organizationId,
      status: WorkforceEmploymentStatus.ACTIVE,
      satelliteStaffLogin: { equals: normalized, mode: "insensitive" },
      ...(excludeEmploymentId ? { id: { not: excludeEmploymentId } } : {}),
    },
  });
  if (taken) {
    throw new ConflictException({
      code: "LOGIN_TAKEN",
      message: "Satellite login is already assigned to another active employment",
    });
  }
}

export function staffCodeFromEmployment(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

export function defaultSatelliteStaffLogin(employmentId: string): string {
  return `emp-${staffCodeFromEmployment(employmentId).toLowerCase()}`;
}

/** Normalize optional CP override; throws on invalid shape. */
export function normalizeSatelliteStaffLogin(raw: string | undefined | null): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  const login = trimmed.toLowerCase();
  if (!LOGIN_RE.test(login)) {
    throw new BadRequestException(
      "login must be 1–64 chars: lowercase letters, digits, dot, hyphen",
    );
  }
  return login;
}

/**
 * Normalize a new plaintext PIN from the operator. Does not invent defaults.
 * Validates policy for NEW inputs only.
 */
export function normalizeNewSatelliteStaffPin(
  raw: string | undefined | null,
): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 32) {
    throw new BadRequestException("pin must be at most 32 characters");
  }
  const policy = validateNewStaffPin(trimmed);
  if (!policy.ok) {
    throw new BadRequestException({
      code: "PIN_WEAK",
      message: "PIN does not meet strength policy",
      reason: policy.reason,
    });
  }
  return trimmed;
}

/** @deprecated Prefer normalizeNewSatelliteStaffPin — kept for call-site rename. */
export function normalizeSatelliteStaffPin(
  raw: string | undefined | null,
): string | undefined {
  return normalizeNewSatelliteStaffPin(raw);
}

export function resolveSatelliteStaffLogin(
  employmentId: string,
  stored: string | null | undefined,
  override?: string | null,
): string {
  const fromOverride = normalizeSatelliteStaffLogin(override ?? undefined);
  if (fromOverride) return fromOverride;
  const fromStored = normalizeSatelliteStaffLogin(stored ?? undefined);
  if (fromStored) return fromStored;
  return defaultSatelliteStaffLogin(employmentId);
}

export type StaffPinSecretSource = {
  /** Fresh plaintext from operator (will be hashed; never persisted). */
  pinOverride?: string | null;
  satelliteStaffPinHash?: string | null;
  /** Legacy plaintext column — TODO(contract): remove after backfill clears all rows. */
  satelliteStaffPin?: string | null;
};

/**
 * Resolve scrypt pinHash for STAFF_PROVISIONED emit / CP storage.
 * Prefer override → stored hash → hash of legacy plaintext → PIN_REQUIRED.
 */
export async function requireSatelliteStaffPinHash(
  source: StaffPinSecretSource,
): Promise<string> {
  const override = source.pinOverride?.trim();
  if (override) {
    const normalized = normalizeNewSatelliteStaffPin(override);
    if (!normalized) {
      throw pinRequired();
    }
    return hashStaffPin(normalized);
  }
  const storedHash = source.satelliteStaffPinHash?.trim();
  if (storedHash && isStaffPinHash(storedHash)) {
    return storedHash;
  }
  // TODO(contract): drop legacy plaintext once satellite_staff_pin is fully cleared.
  const legacy = source.satelliteStaffPin?.trim();
  if (legacy) {
    return hashStaffPin(legacy);
  }
  throw pinRequired();
}

/**
 * Verify a candidate PIN against stored hash, with legacy plaintext fallback.
 * TODO(contract): remove plaintext branch after backfill.
 */
export async function verifyStoredStaffPin(
  candidate: string,
  stored: {
    satelliteStaffPinHash?: string | null;
    satelliteStaffPin?: string | null;
  },
): Promise<boolean> {
  const hash = stored.satelliteStaffPinHash?.trim();
  if (hash && isStaffPinHash(hash)) {
    return verifyStaffPin(candidate, hash);
  }
  const legacy = stored.satelliteStaffPin?.trim();
  if (legacy) {
    return candidate === legacy;
  }
  return false;
}

function pinRequired(): BadRequestException {
  return new BadRequestException({
    code: "PIN_REQUIRED",
    message: "PIN is required for satellite login",
  });
}
