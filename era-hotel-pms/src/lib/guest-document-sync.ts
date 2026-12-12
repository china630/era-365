import type { Prisma } from '@prisma/client';
import { GUEST_FIN_DOC_TYPES, GUEST_PASSPORT_DOC_TYPES } from '@/lib/guest-list-identity';
import { requestOrganizationId } from '@/lib/request-organization';

type DocClient = Pick<
  Prisma.TransactionClient,
  'guestDocument'
>;

function docKey(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

async function upsertPassportDoc(
  tx: DocClient,
  guestId: string,
  docNumber: string,
) {
  const existing = await tx.guestDocument.findFirst({
    where: { guestId, docType: 'PASSPORT' },
    orderBy: { createdAt: 'desc' },
  });
  if (existing) {
    await tx.guestDocument.update({
      where: { id: existing.id },
      data: { docNumber, isPrimary: true },
    });
    return;
  }
  await tx.guestDocument.create({
    data: {
      organizationId: requestOrganizationId(),
      guestId,
      docType: 'PASSPORT',
      docNumber,
      isPrimary: true,
    },
  });
}

/**
 * FIN is its own GuestDocument (`FIN`), which is in `GUEST_FIN_DOC_TYPES`.
 * An existing `ID_CARD` with a different number is the card serial and is left in place.
 * A row that already stores this FIN (any FIN type, ignoring case and spaces) is updated in place.
 */
async function upsertFinDoc(
  tx: DocClient,
  guestId: string,
  fin: string,
  isPrimary: boolean,
) {
  const key = docKey(fin);
  const rows = await tx.guestDocument.findMany({
    where: { guestId, docType: { in: [...GUEST_FIN_DOC_TYPES] } },
    orderBy: { createdAt: 'desc' },
  });
  const same = rows.find((row) => docKey(row.docNumber) === key);
  if (same) {
    await tx.guestDocument.update({
      where: { id: same.id },
      data: { docNumber: fin, isPrimary },
    });
    return;
  }
  const slot = rows.find((row) => row.docType === 'FIN' || row.docType === 'NATIONAL_ID');
  if (slot) {
    await tx.guestDocument.update({
      where: { id: slot.id },
      data: { docNumber: fin, isPrimary },
    });
    return;
  }
  await tx.guestDocument.create({
    data: {
      organizationId: requestOrganizationId(),
      guestId,
      docType: 'FIN',
      docNumber: fin,
      isPrimary,
    },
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
  },
) {
  const fin = input.nationalIdFin?.trim();
  const passport = input.passportNumber?.trim();
  if (fin) {
    await upsertFinDoc(tx, guestId, fin, !passport);
  }
  if (passport) {
    await upsertPassportDoc(tx, guestId, passport);
  }
}

export { GUEST_FIN_DOC_TYPES, GUEST_PASSPORT_DOC_TYPES };
