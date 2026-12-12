import { splitMrzGivenNames, titleCaseMrzName } from '@/lib/mrz/names';
import { personalNumberFromFields } from '@/lib/mrz/personal-number';

export type MrzFormat = 'TD1' | 'TD2' | 'TD3';
export type MrzDocType = 'ID_CARD' | 'PASSPORT';

export type MrzDocument = {
  format: MrzFormat;
  /** TD1/TD2 codes I*, A*, C* are ID cards. TD3 P* is a passport. */
  docType: MrzDocType;
  issuingCountry: string;
  nationality: string;
  documentNumber: string;
  /** FIN or other personal number. Empty when the field is blank or fails the country rule. */
  personalNumber: string;
  /** Raw ICAO name field with << separators, e.g. ERIKSSON<<ANNA<MARIA */
  nameFieldRaw: string;
  lastName: string;
  firstName: string;
  middleName: string;
  birthDate: string;
  expiryDate: string;
  sex: 'MALE' | 'FEMALE' | '';
  checksOk: boolean;
};

const WEIGHTS = [7, 3, 1];

export function mrzCharValue(ch: string): number {
  if (ch >= '0' && ch <= '9') return ch.charCodeAt(0) - 48;
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 55;
  if (ch === '<') return 0;
  return -1;
}

export function mrzCheckDigit(input: string): number {
  let sum = 0;
  for (let i = 0; i < input.length; i += 1) {
    const value = mrzCharValue(input[i] ?? '<');
    sum += (value < 0 ? 0 : value) * WEIGHTS[i % 3]!;
  }
  return sum % 10;
}

export function mrzCheckOk(input: string, digit: string): boolean {
  return digit >= '0' && digit <= '9' && mrzCheckDigit(input) === Number(digit);
}

function yyMmDdToIso(raw: string, kind: 'birth' | 'expiry'): string {
  if (!/^\d{6}$/.test(raw)) return '';
  const yy = Number(raw.slice(0, 2));
  const mm = raw.slice(2, 4);
  const dd = raw.slice(4, 6);
  const now = new Date().getUTCFullYear();
  const currentYY = now % 100;
  const century =
    kind === 'expiry' ? (yy >= currentYY ? 2000 : 2000) : yy > currentYY ? 1900 : 2000;
  const year = kind === 'birth' && yy > currentYY ? 1900 + yy : 2000 + yy;
  const y = kind === 'birth' ? year : century + yy;
  return `${String(y).padStart(4, '0')}-${mm}-${dd}`;
}

function sexOf(ch: string): 'MALE' | 'FEMALE' | '' {
  if (ch === 'M') return 'MALE';
  if (ch === 'F') return 'FEMALE';
  return '';
}

function docTypeOf(code: string, format: MrzFormat): MrzDocType {
  const head = code.replace(/</g, '').charAt(0);
  if (head === 'P') return 'PASSPORT';
  if (head === 'I' || head === 'A' || head === 'C') return 'ID_CARD';
  return format === 'TD3' ? 'PASSPORT' : 'ID_CARD';
}

/**
 * TD1 name lines have no check digit. Tesseract often reads filler `<` as K, C, or L
 * (`SHIRINOVKKCHINGIZ…`, `SHIRINOVCCCHINGIZ…`, `K<`, `<K`).
 * A run of those letters is turned back into `<`. The first two of an internal run
 * are the `<<` separator; any extra characters stay on the given-name side
 * (`CCC` + `HINGIZ` → `<<` + `CHINGIZ`).
 * When `<<` is still missing, a single `<` splits surname and given name.
 * If the names cannot be split, `nameSplitOk` is false and the caller clears `checksOk`.
 */
export function repairMrzNameField(field: string): { field: string; nameSplitOk: boolean } {
  let body = field.toUpperCase().replace(/[^A-Z0-9<]/g, '');
  body = body.replace(/([KCL])\1+$/g, (run) => '<'.repeat(run.length));
  body = body.replace(/<+$/g, '');
  // Padding `<` is not a name separator. K/L next to `<` is the usual OCR of `<<`.
  // C is left for the run rule so `<CHINGIZ` keeps the C.
  if (!body.includes('<<')) {
    body = body.replace(/(?:[KL]<|<[KL])/g, '<<');
  }
  if (!body.includes('<<')) {
    const match = /([KCL])\1+/.exec(body);
    if (match?.index != null) {
      const run = match[0];
      const extra = run.length - 2;
      const repl = `<<${extra > 0 ? run[0]!.repeat(extra) : ''}`;
      body = body.slice(0, match.index) + repl + body.slice(match.index + run.length);
    }
  }
  const trimmed = body.replace(/<+$/g, '');
  if (trimmed.includes('<<')) return { field: trimmed, nameSplitOk: true };
  const parts = trimmed.split('<').filter(Boolean);
  if (parts.length >= 2) {
    const at = trimmed.indexOf('<');
    return {
      field: `${trimmed.slice(0, at)}<<${trimmed.slice(at + 1)}`,
      nameSplitOk: true,
    };
  }
  return { field: trimmed, nameSplitOk: false };
}

function parseNameField(field: string): {
  nameFieldRaw: string;
  lastName: string;
  firstName: string;
  middleName: string;
  nameSplitOk: boolean;
} {
  const repaired = repairMrzNameField(field);
  const trimmed = repaired.field.replace(/<+$/g, '');
  const [lastRaw, givenRaw = ''] = trimmed.split('<<');
  const given = splitMrzGivenNames(givenRaw);
  return {
    nameFieldRaw: trimmed,
    lastName: titleCaseMrzName(lastRaw ?? ''),
    firstName: given.firstName,
    middleName: given.middleName,
    nameSplitOk: repaired.nameSplitOk,
  };
}

function mrzCharLine(line: string): string {
  return line.toUpperCase().replace(/[^A-Z0-9<]/g, '');
}

function collectLines(text: string): string[] {
  const split = text
    .toUpperCase()
    .split(/\r?\n/)
    .map(mrzCharLine)
    .filter((line) => line.length >= 30);
  const glued = text.toUpperCase().replace(/[^A-Z0-9<]/g, '');
  const chunks: string[] = [];
  if (glued.length === 90) {
    chunks.push(glued.slice(0, 30), glued.slice(30, 60), glued.slice(60, 90));
  } else if (glued.length === 88) {
    chunks.push(glued.slice(0, 44), glued.slice(44, 88));
  } else if (glued.length === 72) {
    chunks.push(glued.slice(0, 36), glued.slice(36, 72));
  }
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const line of [...split, ...chunks]) {
    if (seen.has(line)) continue;
    seen.add(line);
    lines.push(line);
  }
  return lines.slice(0, 12);
}

function parseTd3(line1: string, line2: string): { doc: MrzDocument; score: number } | null {
  if (line1.length < 44 || line2.length < 44) return null;
  const a = line1.slice(0, 44);
  const b = line2.slice(0, 44);
  const names = parseNameField(a.slice(5));
  const number = b.slice(0, 9).replace(/<+$/g, '');
  const optionalDigit = b[42] ?? '';
  const checks = [
    mrzCheckOk(b.slice(0, 9), b[9] ?? ''),
    mrzCheckOk(b.slice(13, 19), b[19] ?? ''),
    mrzCheckOk(b.slice(21, 27), b[27] ?? ''),
    optionalDigit === '<' || mrzCheckOk(b.slice(28, 42), optionalDigit),
    mrzCheckOk(b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 43), b[43] ?? ''),
  ];
  const issuingCountry = a.slice(2, 5).replace(/</g, '');
  const nationality = b.slice(10, 13).replace(/</g, '');
  const personalNumber = personalNumberFromFields(b.slice(28, 42), '', nationality, issuingCountry);
  const digitsOk = checks.every(Boolean);
  return {
    score: checks.filter(Boolean).length,
    doc: {
      format: 'TD3',
      docType: docTypeOf(a.slice(0, 2), 'TD3'),
      issuingCountry,
      nationality,
      documentNumber: number,
      personalNumber,
      nameFieldRaw: names.nameFieldRaw,
      lastName: names.lastName,
      firstName: names.firstName,
      middleName: names.middleName,
      birthDate: yyMmDdToIso(b.slice(13, 19), 'birth'),
      expiryDate: yyMmDdToIso(b.slice(21, 27), 'expiry'),
      sex: sexOf(b[20] ?? '<'),
      checksOk: digitsOk && names.nameSplitOk,
    },
  };
}

function parseTd2(line1: string, line2: string): { doc: MrzDocument; score: number } | null {
  if (line1.length < 36 || line2.length < 36) return null;
  const a = line1.slice(0, 36);
  const b = line2.slice(0, 36);
  const names = parseNameField(a.slice(5));
  const number = b.slice(0, 9).replace(/<+$/g, '');
  const checks = [
    mrzCheckOk(b.slice(0, 9), b[9] ?? ''),
    mrzCheckOk(b.slice(13, 19), b[19] ?? ''),
    mrzCheckOk(b.slice(21, 27), b[27] ?? ''),
    mrzCheckOk(b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 35), b[35] ?? ''),
  ];
  const issuingCountry = a.slice(2, 5).replace(/</g, '');
  const nationality = b.slice(10, 13).replace(/</g, '');
  const personalNumber = personalNumberFromFields(b.slice(28, 35), '', nationality, issuingCountry);
  const digitsOk = checks.every(Boolean);
  return {
    score: checks.filter(Boolean).length,
    doc: {
      format: 'TD2',
      docType: docTypeOf(a.slice(0, 2), 'TD2'),
      issuingCountry,
      nationality,
      documentNumber: number,
      personalNumber,
      nameFieldRaw: names.nameFieldRaw,
      lastName: names.lastName,
      firstName: names.firstName,
      middleName: names.middleName,
      birthDate: yyMmDdToIso(b.slice(13, 19), 'birth'),
      expiryDate: yyMmDdToIso(b.slice(21, 27), 'expiry'),
      sex: sexOf(b[20] ?? '<'),
      checksOk: digitsOk && names.nameSplitOk,
    },
  };
}

function parseTd1(lines: [string, string, string]): { doc: MrzDocument; score: number } | null {
  const [a, b, c] = lines.map((line) => line.slice(0, 30)) as [string, string, string];
  if (a.length < 30 || b.length < 30 || c.length < 30) return null;
  const names = parseNameField(c);
  const number = a.slice(5, 14).replace(/<+$/g, '');
  const checks = [
    mrzCheckOk(a.slice(5, 14), a[14] ?? ''),
    mrzCheckOk(b.slice(0, 6), b[6] ?? ''),
    mrzCheckOk(b.slice(8, 14), b[14] ?? ''),
    mrzCheckOk(a.slice(5, 30) + b.slice(0, 7) + b.slice(8, 15) + b.slice(18, 29), b[29] ?? ''),
  ];
  const issuingCountry = a.slice(2, 5).replace(/</g, '');
  const nationality = b.slice(15, 18).replace(/</g, '');
  const personalNumber = personalNumberFromFields(
    a.slice(15, 30),
    b.slice(18, 29),
    nationality,
    issuingCountry,
  );
  const digitsOk = checks.every(Boolean);
  return {
    score: checks.filter(Boolean).length,
    doc: {
      format: 'TD1',
      docType: docTypeOf(a.slice(0, 2), 'TD1'),
      issuingCountry,
      nationality,
      documentNumber: number,
      personalNumber,
      nameFieldRaw: names.nameFieldRaw,
      lastName: names.lastName,
      firstName: names.firstName,
      middleName: names.middleName,
      birthDate: yyMmDdToIso(b.slice(0, 6), 'birth'),
      expiryDate: yyMmDdToIso(b.slice(8, 14), 'expiry'),
      sex: sexOf(b[7] ?? '<'),
      checksOk: digitsOk && names.nameSplitOk,
    },
  };
}

type Scored = { doc: MrzDocument; score: number };

function prefer(best: Scored | null, next: Scored | null): Scored | null {
  if (!next) return best;
  if (!best || next.score > best.score) return next;
  if (next.score === best.score && next.doc.checksOk && !best.doc.checksOk) return next;
  return best;
}

/**
 * Pick MRZ lines by check digits, not by "the first lines that are long enough".
 * A 90 / 88 / 72 character blob with no line breaks is TD1 / TD3 / TD2.
 */
export function parseMrz(text: string): MrzDocument | null {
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
  if (
    best.score === 0 &&
    !best.doc.documentNumber &&
    !best.doc.birthDate &&
    !best.doc.lastName
  ) {
    return null;
  }
  return best.doc;
}
