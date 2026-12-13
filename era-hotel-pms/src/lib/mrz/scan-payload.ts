import { guestComposedFullName } from '@/lib/guest-identity.shared';
import type { MrzDocument } from '@/lib/mrz/parse';
import { isValidAzFin, mapNationalityToIso } from '@/lib/person-documents';

export type MrzScanFields = {
  lastName: string;
  firstName: string;
  middleName: string;
  nameFieldRaw?: string;
  nationality: string;
  issuingCountry: string;
  documentNumber: string;
  personalNumber?: string;
  docType?: 'ID_CARD' | 'PASSPORT';
  birthDate: string;
  expiryDate: string;
  sex: string;
  checksOk: boolean;
};

/** ISO alpha-2 for a scan. Unspecified ICAO codes (`UTO`, `XXA`…) become `XX` and may be saved. */
export function mrzSaveNationality(nationality: string, issuingCountry: string): string | null {
  return mapNationalityToIso(nationality) || mapNationalityToIso(issuingCountry);
}

/**
 * Guest PATCH/POST body. Empty MRZ fields are omitted so a replace cannot
 * write null over middleName, sex, or birthDate. The travel document itself
 * is saved by the document upsert, not as `passportNumber` (that second write
 * created a duplicate passport and rewrote the previous expiry).
 */
export function mrzGuestPatch(parsed: MrzScanFields): Record<string, string> | null {
  const nationality = mrzSaveNationality(parsed.nationality, parsed.issuingCountry);
  if (!nationality) return null;
  const firstName = parsed.firstName.trim();
  const lastName = parsed.lastName.trim();
  const middleName = parsed.middleName.trim();
  const body: Record<string, string> = {
    fullName: guestComposedFullName({ firstName, middleName, lastName }),
    firstName,
    lastName,
    nationality,
  };
  if (middleName) body.middleName = middleName;
  const sex = parsed.sex.trim();
  if (sex && sex !== 'X' && sex !== '<') body.sex = sex;
  const birthDate = parsed.birthDate.trim();
  if (birthDate) body.birthDate = birthDate;
  const fin = (parsed.personalNumber ?? '').trim();
  if (isValidAzFin(fin)) body.nationalIdFin = fin.toUpperCase();
  return body;
}

export function mrzTravelDocumentBody(
  parsed: MrzScanFields,
  isPrimary: boolean,
): Record<string, string | boolean> | null {
  const nationality = mrzSaveNationality(parsed.nationality, parsed.issuingCountry);
  const docNumber = parsed.documentNumber.trim();
  if (!nationality || !docNumber) return null;
  const body: Record<string, string | boolean> = {
    docType: parsed.docType === 'ID_CARD' ? 'ID_CARD' : 'PASSPORT',
    docNumber,
    nationality: mapNationalityToIso(parsed.issuingCountry) || nationality,
    isPrimary,
  };
  const expiresAt = parsed.expiryDate.trim();
  if (expiresAt) body.expiresAt = expiresAt;
  const mrzNameField = parsed.nameFieldRaw?.trim();
  if (mrzNameField) body.mrzNameField = mrzNameField;
  return body;
}

/** Higher is better. A passing check digit outranks any OCR rotation that only scored more fields. */
export function mrzParseRank(checksOk: boolean, score: number): number {
  return (checksOk ? 100 : 0) + score;
}

export function mrzDocumentExpired(expiryDate: string, todayYmd: string): boolean {
  const expiry = expiryDate.trim();
  return Boolean(expiry) && expiry < todayYmd;
}

type StayIdentity = {
  firstName: string;
  middleName: string;
  lastName: string;
  sex: string;
  birthDate: string;
  nationality: string;
  passportNo: string;
  idCardNo: string;
};

/**
 * Copy a scan onto a stay guest. An ID-card serial is neither the passport
 * number nor the FIN. Only a parsed personal number may fill `idCardNo`.
 */
export function applyMrzToStayGuest<T extends StayIdentity>(row: T, doc: MrzDocument): T {
  const fin = doc.personalNumber.trim();
  const iso = mapNationalityToIso(doc.nationality) || mapNationalityToIso(doc.issuingCountry);
  return {
    ...row,
    firstName: doc.firstName || row.firstName,
    middleName: doc.middleName || row.middleName,
    lastName: doc.lastName || row.lastName,
    sex: doc.sex === 'MALE' ? 'M' : doc.sex === 'FEMALE' ? 'F' : row.sex,
    birthDate: doc.birthDate || row.birthDate,
    nationality: iso || doc.nationality || row.nationality,
    passportNo: doc.docType === 'PASSPORT' ? doc.documentNumber || row.passportNo : row.passportNo,
    idCardNo: fin || row.idCardNo,
  };
}
