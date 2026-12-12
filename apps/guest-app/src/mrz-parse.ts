/**
 * Guest-phone MRZ parser. Same line selection, TD1/TD2/TD3, OCR filler repair,
 * and personal-number rules as era-hotel-pms/src/lib/mrz/parse.ts.
 * The app cannot import the hotel package, so the rules live here too.
 */

const WEIGHTS = [7, 3, 1];
const FIN_RE = /^[0-9A-HJ-NP-Z]{7}$/;

function mrzCharValue(ch: string): number {
  if (ch >= "0" && ch <= "9") return ch.charCodeAt(0) - 48;
  if (ch >= "A" && ch <= "Z") return ch.charCodeAt(0) - 55;
  if (ch === "<") return 0;
  return -1;
}

function mrzCheckDigit(input: string): number {
  let sum = 0;
  for (let i = 0; i < input.length; i += 1) {
    const value = mrzCharValue(input[i] ?? "<");
    sum += (value < 0 ? 0 : value) * WEIGHTS[i % 3]!;
  }
  return sum % 10;
}

function mrzCheckOk(input: string, digit: string): boolean {
  return digit >= "0" && digit <= "9" && mrzCheckDigit(input) === Number(digit);
}

function titleCase(raw: string): string {
  return raw
    .split("<")
    .filter(Boolean)
    .map((part) =>
      part
        .split(/([-'])/)
        .map((piece) => {
          if (piece === "-" || piece === "'") return piece;
          if (!piece) return "";
          return piece.charAt(0) + piece.slice(1).toLowerCase();
        })
        .join(""),
    )
    .join(" ");
}

function repairNameField(field: string): { field: string; nameSplitOk: boolean } {
  let body = field.toUpperCase().replace(/[^A-Z0-9<]/g, "");
  body = body.replace(/([KCL])\1+$/g, (run) => "<".repeat(run.length));
  body = body.replace(/<+$/g, "");
  if (!body.includes("<<")) {
    body = body.replace(/(?:[KL]<|<[KL])/g, "<<");
  }
  if (!body.includes("<<")) {
    const match = /([KCL])\1+/.exec(body);
    if (match?.index != null) {
      const run = match[0];
      const extra = run.length - 2;
      const repl = `<<${extra > 0 ? run[0]!.repeat(extra) : ""}`;
      body = body.slice(0, match.index) + repl + body.slice(match.index + run.length);
    }
  }
  const trimmed = body.replace(/<+$/g, "");
  if (trimmed.includes("<<")) return { field: trimmed, nameSplitOk: true };
  const parts = trimmed.split("<").filter(Boolean);
  if (parts.length >= 2) {
    const at = trimmed.indexOf("<");
    return { field: `${trimmed.slice(0, at)}<<${trimmed.slice(at + 1)}`, nameSplitOk: true };
  }
  return { field: trimmed, nameSplitOk: false };
}

function parseNameField(field: string): {
  lastName: string;
  firstName: string;
  middleName: string;
  nameSplitOk: boolean;
} {
  const repaired = repairNameField(field);
  const trimmed = repaired.field.replace(/<+$/g, "");
  const [lastRaw, givenRaw = ""] = trimmed.split("<<");
  const given = givenRaw.split("<").filter(Boolean);
  return {
    lastName: titleCase(lastRaw ?? ""),
    firstName: titleCase(given[0] ?? ""),
    middleName: titleCase(given.slice(1).join("<")),
    nameSplitOk: repaired.nameSplitOk,
  };
}

function yyMmDdToIso(raw: string, kind: "birth" | "expiry"): string {
  if (!/^\d{6}$/.test(raw)) return "";
  const yy = Number(raw.slice(0, 2));
  const mm = raw.slice(2, 4);
  const dd = raw.slice(4, 6);
  const currentYY = new Date().getUTCFullYear() % 100;
  const year = kind === "birth" && yy > currentYY ? 1900 + yy : 2000 + yy;
  return `${String(year).padStart(4, "0")}-${mm}-${dd}`;
}

function sexOf(ch: string): "MALE" | "FEMALE" | "" {
  if (ch === "M") return "MALE";
  if (ch === "F") return "FEMALE";
  return "";
}

export type GuestMrzDocType = "ID_CARD" | "PASSPORT";

export type GuestMrzDocument = {
  format: "TD1" | "TD2" | "TD3";
  docType: GuestMrzDocType;
  documentNumber: string;
  personalNumber: string;
  lastName: string;
  firstName: string;
  middleName: string;
  birthDate: string;
  expiryDate: string;
  nationality: string;
  sex: "MALE" | "FEMALE" | "";
  checksOk: boolean;
};

function docTypeOf(code: string, format: GuestMrzDocument["format"]): GuestMrzDocType {
  const head = code.replace(/</g, "").charAt(0);
  if (head === "P") return "PASSPORT";
  if (head === "I" || head === "A" || head === "C") return "ID_CARD";
  return format === "TD3" ? "PASSPORT" : "ID_CARD";
}

function isValidKzIin(value: string): boolean {
  if (!/^\d{12}$/.test(value)) return false;
  const digits = value.split("").map((ch) => Number(ch));
  const weightsA = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const weightsB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];
  const checksum = (weights: number[]) =>
    weights.reduce((sum, weight, index) => sum + weight * digits[index]!, 0) % 11;
  let mod = checksum(weightsA);
  if (mod === 10) mod = checksum(weightsB);
  if (mod === 10) return false;
  return mod === digits[11];
}

function isValidTrTckn(value: string): boolean {
  if (!/^[1-9]\d{10}$/.test(value)) return false;
  const digits = value.split("").map((ch) => Number(ch));
  const odd = digits[0]! + digits[2]! + digits[4]! + digits[6]! + digits[8]!;
  const even = digits[1]! + digits[3]! + digits[5]! + digits[7]!;
  const tenth = ((odd * 7 - even) % 10 + 10) % 10;
  if (tenth !== digits[9]) return false;
  return digits.slice(0, 10).reduce((sum, n) => sum + n, 0) % 10 === digits[10];
}

function isValidUzPinfl(value: string): boolean {
  if (!/^\d{14}$/.test(value)) return false;
  const weights = [7, 3, 1, 7, 3, 1, 7, 3, 1, 7, 3, 1, 7];
  const digits = value.split("").map((ch) => Number(ch));
  const sum = weights.reduce((acc, weight, index) => acc + weight * digits[index]!, 0);
  return sum % 10 === digits[13];
}

const ALPHA3: Record<string, "AZ" | "KZ" | "UZ" | "TR" | "GE"> = {
  AZ: "AZ",
  AZE: "AZ",
  KZ: "KZ",
  KAZ: "KZ",
  UZ: "UZ",
  UZB: "UZ",
  TR: "TR",
  TUR: "TR",
  GE: "GE",
  GEO: "GE",
};

function personalNumberFromField(raw: string, nationality: string, issuer: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/([KCL])\1{2,}$/g, (run) => "<".repeat(run.length))
    .replace(/</g, "")
    .replace(/\s+/g, "");
  if (!cleaned || !/^[A-Z0-9]+$/.test(cleaned)) return "";
  const country = ALPHA3[nationality.toUpperCase()] ?? ALPHA3[issuer.toUpperCase()];
  if (country === "AZ") return FIN_RE.test(cleaned) ? cleaned : "";
  if (country === "KZ") return isValidKzIin(cleaned) ? cleaned : "";
  if (country === "UZ") return isValidUzPinfl(cleaned) ? cleaned : "";
  if (country === "TR") return isValidTrTckn(cleaned) ? cleaned : "";
  if (country === "GE") return /^\d{11}$/.test(cleaned) ? cleaned : "";
  return cleaned;
}

function personalNumber(primary: string, secondary: string, nationality: string, issuer: string): string {
  return (
    personalNumberFromField(primary, nationality, issuer) ||
    personalNumberFromField(secondary, nationality, issuer)
  );
}

type Scored = { doc: GuestMrzDocument; score: number };

function parseTd3(line1: string, line2: string): Scored | null {
  if (line1.length < 44 || line2.length < 44) return null;
  const a = line1.slice(0, 44);
  const b = line2.slice(0, 44);
  const names = parseNameField(a.slice(5));
  const optionalDigit = b[42] ?? "";
  const checks = [
    mrzCheckOk(b.slice(0, 9), b[9] ?? ""),
    mrzCheckOk(b.slice(13, 19), b[19] ?? ""),
    mrzCheckOk(b.slice(21, 27), b[27] ?? ""),
    optionalDigit === "<" || mrzCheckOk(b.slice(28, 42), optionalDigit),
    mrzCheckOk(b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 43), b[43] ?? ""),
  ];
  const issuingCountry = a.slice(2, 5).replace(/</g, "");
  const nationality = b.slice(10, 13).replace(/</g, "");
  const digitsOk = checks.every(Boolean);
  return {
    score: checks.filter(Boolean).length,
    doc: {
      format: "TD3",
      docType: docTypeOf(a.slice(0, 2), "TD3"),
      documentNumber: b.slice(0, 9).replace(/<+$/g, ""),
      personalNumber: personalNumber(b.slice(28, 42), "", nationality, issuingCountry),
      lastName: names.lastName,
      firstName: names.firstName,
      middleName: names.middleName,
      birthDate: yyMmDdToIso(b.slice(13, 19), "birth"),
      expiryDate: yyMmDdToIso(b.slice(21, 27), "expiry"),
      nationality,
      sex: sexOf(b[20] ?? "<"),
      checksOk: digitsOk && names.nameSplitOk,
    },
  };
}

function parseTd2(line1: string, line2: string): Scored | null {
  if (line1.length < 36 || line2.length < 36) return null;
  const a = line1.slice(0, 36);
  const b = line2.slice(0, 36);
  const names = parseNameField(a.slice(5));
  const checks = [
    mrzCheckOk(b.slice(0, 9), b[9] ?? ""),
    mrzCheckOk(b.slice(13, 19), b[19] ?? ""),
    mrzCheckOk(b.slice(21, 27), b[27] ?? ""),
    mrzCheckOk(b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 35), b[35] ?? ""),
  ];
  const issuingCountry = a.slice(2, 5).replace(/</g, "");
  const nationality = b.slice(10, 13).replace(/</g, "");
  const digitsOk = checks.every(Boolean);
  return {
    score: checks.filter(Boolean).length,
    doc: {
      format: "TD2",
      docType: docTypeOf(a.slice(0, 2), "TD2"),
      documentNumber: b.slice(0, 9).replace(/<+$/g, ""),
      personalNumber: personalNumber(b.slice(28, 35), "", nationality, issuingCountry),
      lastName: names.lastName,
      firstName: names.firstName,
      middleName: names.middleName,
      birthDate: yyMmDdToIso(b.slice(13, 19), "birth"),
      expiryDate: yyMmDdToIso(b.slice(21, 27), "expiry"),
      nationality,
      sex: sexOf(b[20] ?? "<"),
      checksOk: digitsOk && names.nameSplitOk,
    },
  };
}

function parseTd1(lines: [string, string, string]): Scored | null {
  const [a, b, c] = lines.map((line) => line.slice(0, 30)) as [string, string, string];
  if (a.length < 30 || b.length < 30 || c.length < 30) return null;
  const names = parseNameField(c);
  const checks = [
    mrzCheckOk(a.slice(5, 14), a[14] ?? ""),
    mrzCheckOk(b.slice(0, 6), b[6] ?? ""),
    mrzCheckOk(b.slice(8, 14), b[14] ?? ""),
    mrzCheckOk(a.slice(5, 30) + b.slice(0, 7) + b.slice(8, 15) + b.slice(18, 29), b[29] ?? ""),
  ];
  const issuingCountry = a.slice(2, 5).replace(/</g, "");
  const nationality = b.slice(15, 18).replace(/</g, "");
  const digitsOk = checks.every(Boolean);
  return {
    score: checks.filter(Boolean).length,
    doc: {
      format: "TD1",
      docType: docTypeOf(a.slice(0, 2), "TD1"),
      documentNumber: a.slice(5, 14).replace(/<+$/g, ""),
      personalNumber: personalNumber(a.slice(15, 30), b.slice(18, 29), nationality, issuingCountry),
      lastName: names.lastName,
      firstName: names.firstName,
      middleName: names.middleName,
      birthDate: yyMmDdToIso(b.slice(0, 6), "birth"),
      expiryDate: yyMmDdToIso(b.slice(8, 14), "expiry"),
      nationality,
      sex: sexOf(b[7] ?? "<"),
      checksOk: digitsOk && names.nameSplitOk,
    },
  };
}

function prefer(best: Scored | null, next: Scored | null): Scored | null {
  if (!next) return best;
  if (!best || next.score > best.score) return next;
  if (next.score === best.score && next.doc.checksOk && !best.doc.checksOk) return next;
  return best;
}

function collectLines(text: string): string[] {
  const split = text
    .toUpperCase()
    .split(/\r?\n/)
    .map((line) => line.replace(/[^A-Z0-9<]/g, ""))
    .filter((line) => line.length >= 30);
  const glued = text.toUpperCase().replace(/[^A-Z0-9<]/g, "");
  const chunks: string[] = [];
  if (glued.length === 90) chunks.push(glued.slice(0, 30), glued.slice(30, 60), glued.slice(60, 90));
  else if (glued.length === 88) chunks.push(glued.slice(0, 44), glued.slice(44, 88));
  else if (glued.length === 72) chunks.push(glued.slice(0, 36), glued.slice(36, 72));
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const line of [...split, ...chunks]) {
    if (seen.has(line)) continue;
    seen.add(line);
    lines.push(line);
  }
  return lines.slice(0, 12);
}

/** Green only when ICAO check digits pass and the name line can be split. */
export function parseGuestMrz(text: string): GuestMrzDocument | null {
  const lines = collectLines(text);
  if (lines.length === 0) return null;
  let best: Scored | null = null;
  const td3 = lines.filter((line) => line.length >= 44);
  for (let i = 0; i < td3.length; i += 1) {
    for (let j = 0; j < td3.length; j += 1) {
      if (i === j) continue;
      best = prefer(best, parseTd3(td3[i]!, td3[j]!));
    }
  }
  const td2 = lines.filter((line) => line.length >= 36 && line.length < 44);
  for (let i = 0; i < td2.length; i += 1) {
    for (let j = 0; j < td2.length; j += 1) {
      if (i === j) continue;
      best = prefer(best, parseTd2(td2[i]!, td2[j]!));
    }
  }
  const td1 = lines.filter((line) => line.length >= 30 && line.length < 44);
  for (let i = 0; i < td1.length; i += 1) {
    for (let j = 0; j < td1.length; j += 1) {
      if (i === j) continue;
      for (let k = 0; k < td1.length; k += 1) {
        if (k === i || k === j) continue;
        best = prefer(best, parseTd1([td1[i]!, td1[j]!, td1[k]!]));
      }
    }
  }
  if (!best) return null;
  if (best.score === 0 && !best.doc.documentNumber && !best.doc.birthDate && !best.doc.lastName) {
    return null;
  }
  return best.doc;
}
