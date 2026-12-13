import type { Prisma } from '@prisma/client';
import { GUEST_FIN_DOC_TYPES, GUEST_PASSPORT_DOC_TYPES } from '@/lib/guest-list-identity';
import { requestOrganizationId } from '@/lib/request-organization';

type DocClient = Pick<Prisma.TransactionClient, 'guestDocument'>;

export function normalizeGuestDocNumber(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

export type GuestDocumentUpsert = {
  docType: string;
  docNumber: string;
  serialNo?: string | null;
  issuingAuthority?: string | null;
  nationality?: string | null;
  issuePlace?: string | null;
  isPrimary?: boolean;
  issuedAt?: Date | null;
  expiresAt?: Date | null;
  mrzNameField?: string | null;
};

/**
 * One row per (guest, type, normalized number). A repeat scan updates expiry,
 * issuing country, and the MRZ name field. It does not rewrite a different
 * number's expiry. Becoming primary clears `isPrimary` on the other rows of
 * the same type.
 */
export async function upsertGuestDocumentByNumber(
  tx: DocClient,
  guestId: string,
  input: GuestDocumentUpsert,
) {
  const docType = input.docType.trim().toUpperCase();
  const docNumber = input.docNumber.trim();
  const key = normalizeGuestDocNumber(docNumber);
  const rows = await tx.guestDocument.findMany({
    where: { guestId, docType },
    orderBy: { createdAt: 'desc' },
  });
  const same = rows.find((row) => normalizeGuestDocNumber(row.docNumber) === key);
  const makePrimary = input.isPrimary !== false;
  if (makePrimary) {
    for (const row of rows) {
      if (row.id === same?.id || !row.isPrimary) continue;
      await tx.guestDocument.update({
        where: { id: row.id },
        data: { isPrimary: false },
      });
    }
  }
  const data = {
    docNumber,
    isPrimary: makePrimary,
    ...(input.serialNo !== undefined ? { serialNo: input.serialNo } : {}),
    ...(input.issuingAuthority !== undefined ? { issuingAuthority: input.issuingAuthority } : {}),
    ...(input.nationality !== undefined ? { nationality: input.nationality } : {}),
    ...(input.issuePlace !== undefined ? { issuePlace: input.issuePlace } : {}),
    ...(input.issuedAt !== undefined ? { issuedAt: input.issuedAt } : {}),
    ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
    ...(input.mrzNameField !== undefined ? { mrzNameField: input.mrzNameField } : {}),
  };
  if (same) {
    return tx.guestDocument.update({ where: { id: same.id }, data });
  }
  return tx.guestDocument.create({
    data: {
      organizationId: requestOrganizationId(),
      guestId,
      docType,
      ...data,
    },
  });
}

/**
 * FIN is its own GuestDocument (`FIN`). An `ID_CARD` serial is a different
 * number and a different type, so it is never overwritten by a FIN.
 */
async function upsertFinDoc(
  tx: DocClient,
  guestId: string,
  fin: string,
  isPrimary: boolean,
) {
  await upsertGuestDocumentByNumber(tx, guestId, {
    docType: 'FIN',
    docNumber: fin,
    isPrimary,
  });
}

/** Persist FIN / passport on GuestDocument for list search and MDM backfill. */
export async function syncGuestIdentityDocuments(
  tx: DocClient,
  guestId: string,
  input: {
    nationalIdFin?: string | null;
    passportNumber?: string | null;
    nationality?: string;
    passportExpiresAt?: Date | null;
    passportMrzNameField?: string | null;
    issuingCountry?: string | null;
  },
) {
  const fin = input.nationalIdFin?.trim();
  const passport = input.passportNumber?.trim();
  if (fin) {
    await upsertFinDoc(tx, guestId, fin, !passport);
  }
  if (passport) {
    await upsertGuestDocumentByNumber(tx, guestId, {
      docType: 'PASSPORT',
      docNumber: passport,
      isPrimary: true,
      ...(input.nationality !== undefined || input.issuingCountry !== undefined
        ? { nationality: input.issuingCountry ?? input.nationality ?? null }
        : {}),
      ...(input.passportExpiresAt !== undefined ? { expiresAt: input.passportExpiresAt } : {}),
      ...(input.passportMrzNameField !== undefined
        ? { mrzNameField: input.passportMrzNameField }
        : {}),
    });
  }
}

export { GUEST_FIN_DOC_TYPES, GUEST_PASSPORT_DOC_TYPES };
