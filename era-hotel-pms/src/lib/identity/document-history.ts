/**
 * MDM identity-document history.
 * One current document per kind. Older passports stay as archive rows.
 * Scan bytes are never stored on the document; only an object-storage key.
 */

import { assertStoredScan } from "@/lib/identity/scan-policy";

export type IdentityDocumentKind = "PASSPORT" | "ID_CARD";
export type IdentityScanRole = "PAGE" | "VISA";

export type IdentityScanRecord = {
  id: string;
  pageIndex: number;
  role: IdentityScanRole;
  storageKey: string;
  contentType: string;
  byteSize: number;
  sha256: string;
};

export type IdentityDocumentRecord = {
  id: string;
  personId: string;
  kind: IdentityDocumentKind;
  isCurrent: boolean;
  issuingCountry: string;
  birthCountry: string | null;
  livingCountry: string | null;
  issuingAuthority: string | null;
  issuingOrganisation: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  series: string | null;
  number: string | null;
  scans: IdentityScanRecord[];
};

export type IdentityDocumentDraft = Omit<IdentityDocumentRecord, "isCurrent" | "scans">;

export function currentDocument(
  history: readonly IdentityDocumentRecord[],
  kind: IdentityDocumentKind,
): IdentityDocumentRecord | null {
  return history.find((row) => row.kind === kind && row.isCurrent) ?? null;
}

/** Archive the previous current document of the same kind and append the new current row. */
export function appendIdentityDocument(
  history: readonly IdentityDocumentRecord[],
  draft: IdentityDocumentDraft,
): IdentityDocumentRecord[] {
  const archived = history.map((row) =>
    row.personId === draft.personId && row.kind === draft.kind && row.isCurrent
      ? { ...row, isCurrent: false }
      : row,
  );
  return [
    ...archived,
    {
      ...draft,
      issuingCountry: (draft.issuingCountry || "AZ").toUpperCase(),
      birthCountry: draft.birthCountry?.toUpperCase() ?? null,
      livingCountry: draft.livingCountry?.toUpperCase() ?? null,
      isCurrent: true,
      scans: [],
    },
  ];
}

export function attachIdentityScan(
  history: readonly IdentityDocumentRecord[],
  documentId: string,
  scan: IdentityScanRecord,
): IdentityDocumentRecord[] {
  assertStoredScan(scan);
  const found = history.some((row) => row.id === documentId);
  if (!found) {
    throw new Error("DOCUMENT_NOT_FOUND");
  }
  return history.map((row) => {
    if (row.id !== documentId) return row;
    const scans = row.scans.filter(
      (item) => !(item.role === scan.role && item.pageIndex === scan.pageIndex),
    );
    return { ...row, scans: [...scans, scan] };
  });
}
