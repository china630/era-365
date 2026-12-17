/** SaveApplication body. Dates are DD-MM-YYYY. Names are Latin uppercase. */

export type EregDependant = {
  surname: string;
  givenName: string;
  birthDate: string;
  sexCode: string;
  relationTypeCode: string;
};

export type EregDraft = {
  surname: string;
  givenName: string;
  nationalityId: string;
  birthCountryId: string;
  birthDate: string;
  sexCode: string;
  livingCountryId: string;
  fromCountryId: string;
  arrivalReasonCode: string;
  arrivalDate: string;
  stayPeriod: number;
  applicantPersonCode: string;
  comments: string;
  language: string;
  documentNumber: string;
  documentImages: string[];
  hasVisa: boolean;
  visaNumber: string;
  multiplicityCode: string;
  visaDurationOfStay: string;
  visaIssDate: string;
  visaExpDate: string;
  visaImage: string;
  dependants: EregDependant[];
  addressId: string;
  placeOfResidenceDocumentsCheck: boolean;
};

export function toPortalDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) {
    throw new Error("PORTAL_DATE");
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

const AZ_LATIN: Record<string, string> = {
  ə: "e",
  Ə: "E",
  ı: "i",
  İ: "I",
  ö: "o",
  Ö: "O",
  ü: "u",
  Ü: "U",
  ş: "s",
  Ş: "S",
  ç: "c",
  Ç: "C",
  ğ: "g",
  Ğ: "G",
};

export function portalLatinUpper(value: string): string {
  const folded = [...value].map((char) => AZ_LATIN[char] ?? char).join("");
  return folded
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z \-']/g, "")
    .trim()
    .toUpperCase();
}

export function buildSaveApplicationPayload(draft: EregDraft): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    Document: draft.documentNumber.trim(),
    DocumentImages: draft.documentImages,
    Surname: portalLatinUpper(draft.surname),
    GivenName: portalLatinUpper(draft.givenName),
    Nationality: draft.nationalityId,
    BirthCountry: draft.birthCountryId,
    BirthDate: toPortalDate(draft.birthDate),
    SexCode: draft.sexCode,
    LivingCountry: draft.livingCountryId,
    FromCountry: draft.fromCountryId,
    ArrivalReasonCode: draft.arrivalReasonCode,
    ArrivalDate: toPortalDate(draft.arrivalDate),
    StayPeriod: draft.stayPeriod,
    ApplicantPersonCode: draft.applicantPersonCode,
    Comments: draft.comments,
    Language: draft.language,
    HasVisa: draft.hasVisa,
    Dependants: draft.dependants.map((row) => ({
      Surname: portalLatinUpper(row.surname),
      GivenName: portalLatinUpper(row.givenName),
      BirthDate: toPortalDate(row.birthDate),
      SexCode: row.sexCode,
      RelationTypeCode: row.relationTypeCode,
    })),
    Address: { Id: draft.addressId },
    AppPlaceOfResidenceDocumentsCheck: draft.placeOfResidenceDocumentsCheck,
  };
  if (draft.hasVisa) {
    payload.VisaNumber = draft.visaNumber;
    payload.MultiplicityCode = draft.multiplicityCode;
    payload.VisaDurationOfStay = draft.visaDurationOfStay;
    payload.VisaIssDate = draft.visaIssDate ? toPortalDate(draft.visaIssDate) : "";
    payload.VisaExpDate = draft.visaExpDate ? toPortalDate(draft.visaExpDate) : "";
    payload.VisaImage = draft.visaImage;
  }
  return payload;
}

export const DEFAULT_EREG_DRAFT: EregDraft = {
  surname: "",
  givenName: "",
  nationalityId: "",
  birthCountryId: "",
  birthDate: "",
  sexCode: "",
  livingCountryId: "",
  fromCountryId: "",
  arrivalReasonCode: "9",
  arrivalDate: "",
  stayPeriod: 90,
  applicantPersonCode: "2",
  comments: "",
  language: "1",
  documentNumber: "",
  documentImages: [],
  hasVisa: false,
  visaNumber: "",
  multiplicityCode: "",
  visaDurationOfStay: "",
  visaIssDate: "",
  visaExpDate: "",
  visaImage: "",
  dependants: [],
  addressId: "",
  placeOfResidenceDocumentsCheck: false,
};
