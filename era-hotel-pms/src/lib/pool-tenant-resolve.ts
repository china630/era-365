import { HttpException } from "@nestjs/common";
import { listCronOrganizationIds, runWithSatelliteTenant } from "@era/satellite-kit";
import { fetchHotelPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { prisma } from "@/lib/prisma";

async function forEachPoolOrg<T>(
  find: (organizationId: string) => Promise<T | null | undefined>,
): Promise<{ organizationId: string; value: T } | null> {
  const organizationIds = await listCronOrganizationIds(fetchHotelPoolOrganizationIds);
  for (const organizationId of organizationIds) {
    const value = await runWithSatelliteTenant({ organizationId }, async () => find(organizationId));
    if (value != null) return { organizationId, value };
  }
  return null;
}

/** Resolve org for a folio id after Finance token auth (no org header on callback). */
export async function resolveOrganizationIdForFolioId(folioId: string): Promise<string | null> {
  const hit = await forEachPoolOrg(async () => {
    const row = await prisma.folio.findUnique({
      where: { id: folioId },
      select: { id: true },
    });
    return row?.id ?? null;
  });
  return hit?.organizationId ?? null;
}

type FiscalRef = {
  fiscalDocumentId?: string;
  invoiceNumber?: string;
  invoiceRef?: string;
};

async function matchFiscalDocument(input: FiscalRef) {
  if (input.fiscalDocumentId) {
    return prisma.fiscalDocument.findUnique({ where: { id: input.fiscalDocumentId }, select: { id: true } });
  }
  if (input.invoiceNumber) {
    return prisma.fiscalDocument.findFirst({
      where: { invoiceNumber: input.invoiceNumber },
      select: { id: true },
    });
  }
  if (input.invoiceRef) {
    return prisma.fiscalDocument.findFirst({
      where: {
        OR: [
          { id: input.invoiceRef },
          { invoiceNumber: input.invoiceRef },
          { fiscalExternalId: input.invoiceRef },
        ],
      },
      select: { id: true },
    });
  }
  return null;
}

export async function resolveOrganizationIdForFiscalDocument(input: FiscalRef): Promise<string | null> {
  if (input.fiscalDocumentId?.trim()) {
    const hit = await forEachPoolOrg(async () => {
      const row = await matchFiscalDocument({ fiscalDocumentId: input.fiscalDocumentId });
      return row?.id ?? null;
    });
    return hit?.organizationId ?? null;
  }

  const organizationIds = await listCronOrganizationIds(fetchHotelPoolOrganizationIds);
  const hits: string[] = [];
  for (const organizationId of organizationIds) {
    const row = await runWithSatelliteTenant({ organizationId }, async () => matchFiscalDocument(input));
    if (row) hits.push(organizationId);
  }
  if (hits.length === 0) return null;
  if (hits.length > 1) {
    throw new HttpException(
      { error: "Ambiguous fiscal document reference across organizations" },
      409,
    );
  }
  return hits[0] ?? null;
}

type RoomHit = { organizationId: string; roomId: string };

/** Pool scan by room number; rejects ambiguous matches across orgs. */
export async function resolveUniqueRoomAcrossPool(roomNumber: string): Promise<RoomHit | null> {
  const trimmed = roomNumber.trim();
  if (!trimmed) return null;
  const organizationIds = await listCronOrganizationIds(fetchHotelPoolOrganizationIds);
  const hits: RoomHit[] = [];
  for (const organizationId of organizationIds) {
    const row = await runWithSatelliteTenant({ organizationId }, async () =>
      prisma.room.findFirst({
        where: { roomNumber: trimmed },
        select: { id: true },
      }),
    );
    if (row) hits.push({ organizationId, roomId: row.id });
  }
  if (hits.length === 0) return null;
  if (hits.length > 1) {
    throw new HttpException(
      { error: "Ambiguous room number across organizations; use channel manager or per-org guest URL" },
      409,
    );
  }
  return hits[0] ?? null;
}