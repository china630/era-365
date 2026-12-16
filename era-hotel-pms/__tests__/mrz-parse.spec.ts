import { parseMrz, parseMrzDetailed, mrzCheckDigit, td1DocumentNumber } from '@/lib/mrz/parse';
import { isValidKzIin, isValidTrTckn, isValidUzPinfl } from '@/lib/mrz/personal-number';
import { normalizeNameKey, titleCaseMrzName } from '@/lib/mrz/names';
import { isSimilarPersonName, latinMetaphone, namesClearlyDiffer, sameMetaphoneName } from '@/lib/guest-name-match';
import { mapNationalityToIso } from '@/lib/person-documents';
import { cyrillicToLatinKey, namesMatchWithTranslit, normalizeMrzNameField } from '@/lib/mrz/transliterate';

const TD3 = [
  'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<',
  'L898902C36UTO7408122F1204159ZE184226B<<<<<10',
].join('\n');

describe('mrz parse', () => {
  it('reads the ICAO TD3 sample and title-cases the name', () => {
    const doc = parseMrz(TD3);
    expect(doc?.checksOk).toBe(true);
    expect(doc?.lastName).toBe('Eriksson');
    expect(doc?.firstName).toBe('Anna');
    expect(doc?.middleName).toBe('Maria');
    expect(doc?.nameFieldRaw).toBe('ERIKSSON<<ANNA<MARIA');
    expect(doc?.documentNumber).toBe('L898902C3');
    expect(normalizeMrzNameField(doc!.nameFieldRaw)).toBe('ERIKSSON<<ANNA<MARIA');
    expect(doc?.nationality).toBe('UTO');
    expect(doc?.birthDate).toBe('1974-08-12');
    expect(doc?.sex).toBe('FEMALE');
    expect(doc?.expiryDate).toBe('2012-04-15');
  });

  it('rejects a broken check digit', () => {
    const broken = TD3.replace('L898902C36', 'L898902C37');
    expect(parseMrz(broken)?.checksOk).toBe(false);
  });

  it('check digit of the sample document number is 6', () => {
    expect(mrzCheckDigit('L898902C3')).toBe(6);
  });

  it('does not treat a specimen optional field as a personal number', () => {
    const doc = parseMrz(TD3);
    expect(doc?.format).toBe('TD3');
    expect(doc?.docType).toBe('PASSPORT');
    expect(doc?.personalNumber).toBe('');
  });
});

const AZ_TD1 = [
  'IAAZEAB221664790YXFST6<<<<<<<<',
  '8407085M3611199AZE<<<<<<<<<<<3',
  'SHIRINOV<<CHINGIZ<<<<<<<<<<<<<',
].join('\n');

function padLine(value: string, size: number, filler = '<'): string {
  return value.padEnd(size, filler).slice(0, size);
}

function td1(opts: {
  code?: string;
  issuer: string;
  number: string;
  optional1?: string;
  birth: string;
  sex: string;
  expiry: string;
  nat: string;
  optional2?: string;
  name: string;
}): string {
  const code = padLine(opts.code ?? 'I<', 2);
  const issuer = padLine(opts.issuer, 3);
  const number = padLine(opts.number, 9);
  const opt1 = padLine(opts.optional1 ?? '', 15);
  const line1 = `${code}${issuer}${number}${mrzCheckDigit(number)}${opt1}`;
  const birth = opts.birth;
  const expiry = opts.expiry;
  const bcd = String(mrzCheckDigit(birth));
  const ecd = String(mrzCheckDigit(expiry));
  const nat = padLine(opts.nat, 3);
  const opt2 = padLine(opts.optional2 ?? '', 11);
  const composite = mrzCheckDigit(line1.slice(5) + birth + bcd + expiry + ecd + opt2);
  const line2 = `${birth}${bcd}${opts.sex}${expiry}${ecd}${nat}${opt2}${composite}`;
  return [line1, line2, padLine(opts.name, 30)].join('\n');
}

function td3(opts: {
  issuer: string;
  number: string;
  nat: string;
  birth: string;
  sex: string;
  expiry: string;
  optional: string;
  name: string;
}): string {
  const line1 = `P<${padLine(opts.issuer, 3)}${padLine(opts.name, 39)}`;
  const number = padLine(opts.number, 9);
  const ncd = String(mrzCheckDigit(number));
  const birth = opts.birth;
  const expiry = opts.expiry;
  const bcd = String(mrzCheckDigit(birth));
  const ecd = String(mrzCheckDigit(expiry));
  const opt = padLine(opts.optional, 14);
  const ocd = String(mrzCheckDigit(opt));
  const body = `${number}${ncd}${padLine(opts.nat, 3)}${birth}${bcd}${opts.sex}${expiry}${ecd}${opt}${ocd}`;
  const composite = mrzCheckDigit(body.slice(0, 10) + body.slice(13, 20) + body.slice(21, 43));
  return `${line1}\n${body}${composite}`;
}

function td2(opts: {
  issuer: string;
  number: string;
  nat: string;
  birth: string;
  sex: string;
  expiry: string;
  optional?: string;
  name: string;
}): string {
  const line1 = `I<${padLine(opts.issuer, 3)}${padLine(opts.name, 31)}`;
  const number = padLine(opts.number, 9);
  const ncd = String(mrzCheckDigit(number));
  const birth = opts.birth;
  const expiry = opts.expiry;
  const bcd = String(mrzCheckDigit(birth));
  const ecd = String(mrzCheckDigit(expiry));
  const opt = padLine(opts.optional ?? '', 7);
  const body = `${number}${ncd}${padLine(opts.nat, 3)}${birth}${bcd}${opts.sex}${expiry}${ecd}${opt}`;
  const composite = mrzCheckDigit(body.slice(0, 10) + body.slice(13, 20) + body.slice(21, 35));
  return `${line1}\n${body}${composite}`;
}

function kzIin(first11: string): string {
  const digits = first11.split('').map((ch) => Number(ch));
  const weightsA = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const weightsB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];
  const checksum = (weights: number[]) =>
    weights.reduce((sum, weight, index) => sum + weight * digits[index]!, 0) % 11;
  let mod = checksum(weightsA);
  if (mod === 10) mod = checksum(weightsB);
  if (mod === 10) throw new Error('sample IIN needs another body');
  return first11 + String(mod);
}

describe('AZ ID and OCR', () => {
  it('reads the real AZ ID TD1 sample', () => {
    const doc = parseMrz(AZ_TD1);
    expect(doc?.checksOk).toBe(true);
    expect(doc?.format).toBe('TD1');
    expect(doc?.docType).toBe('ID_CARD');
    expect(doc?.documentNumber).toBe('AB2216647');
    expect(doc?.personalNumber).toBe('0YXFST6');
    expect(doc?.lastName).toBe('Shirinov');
    expect(doc?.firstName).toBe('Chingiz');
    expect(doc?.birthDate).toBe('1984-07-08');
    expect(doc?.sex).toBe('MALE');
    expect(doc?.expiryDate).toBe('2036-11-19');
    expect(doc?.nationality).toBe('AZE');
    expect(doc?.issuingCountry).toBe('AZE');
  });

  it('repairs filler OCR on the name line', () => {
    const [line1, line2] = AZ_TD1.split('\n');
    const cases = [
      'SHIRINOVKKCHINGIZKKKKKKKKKKKKK',
      'SHIRINOVCCCHINGIZCCCCCCCCCCCCC',
      padLine('SHIRINOVK<CHINGIZ', 30),
      padLine('SHIRINOV<KCHINGIZ', 30),
      padLine('SHIRINOV<CHINGIZ', 30),
    ];
    for (const name of cases) {
      const doc = parseMrz([line1, line2, name].join('\n'));
      expect(doc?.checksOk).toBe(true);
      expect(doc?.lastName).toBe('Shirinov');
      expect(doc?.firstName).toBe('Chingiz');
    }
  });

  it('marks a name line that cannot be split as doubtful', () => {
    const [line1, line2] = AZ_TD1.split('\n');
    const doc = parseMrz([line1, line2, 'SHIRINOVCHINGIZXXXXXXXXXXXXXXX'].join('\n'));
    expect(doc?.checksOk).toBe(false);
    expect(doc?.documentNumber).toBe('AB2216647');
  });

  it('picks the TD1 lines by check digits when junk lines are present and the order is scrambled', () => {
    const lines = AZ_TD1.split('\n');
    const scrambled = ['XXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', lines[2], lines[0], lines[1]].join('\n');
    const doc = parseMrz(scrambled);
    expect(doc?.checksOk).toBe(true);
    expect(doc?.personalNumber).toBe('0YXFST6');
    expect(doc?.lastName).toBe('Shirinov');
  });

  it('splits a 90, 88, or 72 character blob with no line breaks', () => {
    const gluedTd1 = AZ_TD1.replace(/\n/g, '');
    expect(gluedTd1).toHaveLength(90);
    expect(parseMrz(gluedTd1)?.documentNumber).toBe('AB2216647');

    const gluedTd3 = TD3.replace(/\n/g, '');
    expect(gluedTd3).toHaveLength(88);
    expect(parseMrz(gluedTd3)?.format).toBe('TD3');

    const card = td2({
      issuer: 'AZE',
      number: 'AB2216647',
      nat: 'AZE',
      birth: '840708',
      sex: 'M',
      expiry: '361119',
      optional: '0YXFST6',
      name: 'SHIRINOV<<CHINGIZ',
    });
    const gluedTd2 = card.replace(/\n/g, '');
    expect(gluedTd2).toHaveLength(72);
    const doc = parseMrz(gluedTd2);
    expect(doc?.format).toBe('TD2');
    expect(doc?.docType).toBe('ID_CARD');
    expect(doc?.checksOk).toBe(true);
    expect(doc?.lastName).toBe('Shirinov');
    expect(doc?.personalNumber).toBe('0YXFST6');
  });

  it('reads KZ, UZ, TR, and GE personal numbers', () => {
    const iin = kzIin('84070830011');
    expect(isValidKzIin(iin)).toBe(true);
    const kaz = td3({
      issuer: 'KAZ',
      number: 'N12345678',
      nat: 'KAZ',
      birth: '840708',
      sex: 'M',
      expiry: '361119',
      optional: iin,
      name: 'NAZARBAYEV<<NURSULTAN',
    });
    expect(parseMrz(kaz)?.personalNumber).toBe(iin);

    const uzPersonalDigits = '1234567890123';
    const uzDigits = uzPersonalDigits.split('').map(Number);
    const uzWeights = [7, 3, 1, 7, 3, 1, 7, 3, 1, 7, 3, 1, 7];
    const uzCheck = uzWeights.reduce((sum, weight, index) => sum + weight * uzDigits[index]!, 0) % 10;
    const uzPersonalOk = uzPersonalDigits + String(uzCheck);
    expect(isValidUzPinfl(uzPersonalOk)).toBe(true);
    const uz = td1({
      issuer: 'UZB',
      number: 'AA1234567',
      optional1: uzPersonalOk,
      birth: '900101',
      sex: 'M',
      expiry: '300101',
      nat: 'UZB',
      name: 'KARIMOV<<ISLOM',
    });
    expect(parseMrz(uz)?.personalNumber).toBe(uzPersonalOk);

    expect(isValidTrTckn('10000000146')).toBe(true);
    const tur = td3({
      issuer: 'TUR',
      number: 'U12345678',
      nat: 'TUR',
      birth: '900101',
      sex: 'F',
      expiry: '300101',
      optional: '10000000146',
      name: 'YILMAZ<<AYSE',
    });
    expect(parseMrz(tur)?.personalNumber).toBe('10000000146');

    const geo = td3({
      issuer: 'GEO',
      number: '12AB34567',
      nat: 'GEO',
      birth: '900101',
      sex: 'M',
      expiry: '300101',
      optional: '01001012345',
      name: 'BERIDZE<<GIORGI',
    });
    expect(parseMrz(geo)?.personalNumber).toBe('01001012345');
  });

  it('rejects an AZE optional field that is not a FIN', () => {
    const doc = parseMrz(
      td1({
        issuer: 'AZE',
        number: 'AB2216647',
        optional1: 'IIIIIII',
        birth: '840708',
        sex: 'M',
        expiry: '361119',
        nat: 'AZE',
        name: 'SHIRINOV<<CHINGIZ',
      }),
    );
    expect(doc?.checksOk).toBe(true);
    expect(doc?.personalNumber).toBe('');
  });

  it('accepts a mononym when the check digits pass', () => {
    const doc = parseMrz(
      td3({
        issuer: 'IDN',
        number: 'A12345678',
        nat: 'IDN',
        birth: '210621',
        sex: 'M',
        expiry: '300101',
        optional: '',
        name: 'SUKARNO',
      }),
    );
    expect(doc?.checksOk).toBe(true);
    expect(doc?.lastName).toBe('Sukarno');
    expect(doc?.firstName).toBe('');
    expect(doc?.personalNumber).toBe('');
  });

  it('keeps a trailing KK on a max-length name field', () => {
    const name = 'XSHIRINOV<<CHINGIZOVICHAMALIKK';
    expect(name).toHaveLength(30);
    const doc = parseMrz(
      td1({
        issuer: 'AZE',
        number: 'AB2216647',
        optional1: '0YXFST6',
        birth: '840708',
        sex: 'M',
        expiry: '361119',
        nat: 'AZE',
        name,
      }),
    );
    expect(doc?.checksOk).toBe(true);
    expect(doc?.lastName).toBe('Xshirinov');
    expect(doc?.firstName?.toLowerCase()).toContain('malikk');
  });

  it('repairs O/I/L/B and spaces in numeric cells when the check digit then passes', () => {
    const clean = td3({
      issuer: 'D<<',
      number: 'C01X00T47',
      nat: 'D<<',
      birth: '800101',
      sex: 'F',
      expiry: '300101',
      optional: '',
      name: 'MUSTERMANN<<ERIKA',
    });
    const ocr = clean.replace('800101', '8OO1O1');
    expect(parseMrz(ocr)?.checksOk).toBe(true);
    expect(parseMrz(ocr)?.birthDate).toBe('1980-01-01');
    expect(parseMrz(ocr)?.issuingCountry).toBe('D');
    const [line1, line2] = clean.split('\n') as [string, string];
    const spacedName = line1.replace(/</g, ' ');
    expect(parseMrz(`${spacedName}\n${line2}`)?.lastName).toBe('Mustermann');
    expect(parseMrzDetailed(ocr)!.score).toBeGreaterThan(0);
  });

  it('pivots a future birth year back a century and rejects an impossible day', () => {
    const future = parseMrz(
      td3({
        issuer: 'FRA',
        number: '12AB34567',
        nat: 'FRA',
        birth: '301231',
        sex: 'M',
        expiry: '300101',
        optional: 'NOTAFIN',
        name: 'MARTIN<<JEAN',
      }),
    );
    expect(future?.birthDate).toBe('1930-12-31');
    expect(future?.checksOk).toBe(true);
    expect(future?.personalNumber).toBe('');

    const impossible = parseMrz(
      td3({
        issuer: 'FRA',
        number: '12AB34567',
        nat: 'FRA',
        birth: '841332',
        sex: 'M',
        expiry: '300101',
        optional: '',
        name: 'MARTIN<<JEAN',
      }),
    );
    expect(impossible?.birthDate).toBe('');
    expect(impossible?.checksOk).toBe(false);
  });

  it('reads a TD1 document number that overflows into optional data', () => {
    const head = 'AB1234567';
    const extra = '8';
    const numCd = String(mrzCheckDigit(head + extra));
    const opt = `${extra}${numCd}0YXFST6`.padEnd(15, '<').slice(0, 15);
    const line1 = `I<AZE${head}<${opt}`;
    expect(line1).toHaveLength(30);
    expect(td1DocumentNumber(line1)).toEqual({ number: 'AB12345678', checkOk: true });
    const birth = '840708';
    const expiry = '361119';
    const bcd = String(mrzCheckDigit(birth));
    const ecd = String(mrzCheckDigit(expiry));
    const opt2 = ''.padEnd(11, '<');
    const composite = mrzCheckDigit(line1.slice(5) + birth + bcd + expiry + ecd + opt2);
    const line2 = `${birth}${bcd}M${expiry}${ecd}AZE${opt2}${composite}`;
    const line3 = 'SHIRINOV<<CHINGIZ'.padEnd(30, '<');
    const doc = parseMrz([line1, line2, line3].join('\n'));
    expect(doc?.checksOk).toBe(true);
    expect(doc?.documentNumber).toBe('AB12345678');
    expect(doc?.docType).toBe('ID_CARD');
  });
});

describe('name keys', () => {
  it('folds hyphen and case', () => {
    expect(titleCaseMrzName('JEAN-PIERRE')).toBe('Jean-Pierre');
    expect(titleCaseMrzName("O'BRIEN")).toBe("O'Brien");
    expect(normalizeNameKey('Jean-Paul')).toBe(normalizeNameKey('JEAN PAUL'));
    expect(normalizeNameKey('Jean-Paul')).toBe('JEANPAUL');
  });

  it('does not treat Jean-Paul and Jean-Pierre as the same or as a one-letter slip', () => {
    expect(normalizeNameKey('Jean-Paul')).not.toBe(normalizeNameKey('Jean-Pierre'));
    expect(isSimilarPersonName('Jean-Paul', 'Martin', 'Jean-Pierre', 'Martin')).toBe(false);
  });

  it('catches an adjacent typo and a phonetic Jean/Zhan', () => {
    expect(isSimilarPersonName('Pierre', 'Martin', 'Peirre', 'Martin')).toBe(true);
    expect(latinMetaphone('Jean')).toBe(latinMetaphone('Zhan'));
    expect(sameMetaphoneName('Jean', 'Martin', 'Zhan', 'Martin')).toBe(true);
    expect(sameMetaphoneName('Paul', 'Martin', 'Pierre', 'Martin')).toBe(false);
  });

  it('flags a shared passport number when the names clearly differ', () => {
    expect(namesClearlyDiffer('Ali', 'Mammadov', 'Leyla', 'Mammadova')).toBe(true);
    expect(namesClearlyDiffer('Jean-Paul', 'Martin', 'Jean Paul', 'Martin')).toBe(false);
  });

  it('maps common MRZ alpha-3 nationality codes to guest ISO alpha-2', () => {
    expect(mapNationalityToIso('AZE')).toBe('AZ');
    expect(mapNationalityToIso('DEU')).toBe('DE');
    expect(mapNationalityToIso('D')).toBe('DE');
    expect(mapNationalityToIso('D<<')).toBe('DE');
    expect(mapNationalityToIso('GBR')).toBe('GB');
    expect(mapNationalityToIso('GBD')).toBe('GB');
    expect(mapNationalityToIso('GBN')).toBe('GB');
    expect(mapNationalityToIso('GBO')).toBe('GB');
    expect(mapNationalityToIso('GBP')).toBe('GB');
    expect(mapNationalityToIso('GBS')).toBe('GB');
    expect(mapNationalityToIso('RKS')).toBe('XK');
    expect(mapNationalityToIso('CAN')).toBe('CA');
    expect(mapNationalityToIso('JPN')).toBe('JP');
    expect(mapNationalityToIso('SAU')).toBe('SA');
    expect(mapNationalityToIso('PAK')).toBe('PK');
    expect(mapNationalityToIso('IRL')).toBe('IE');
    expect(mapNationalityToIso('PRT')).toBe('PT');
    expect(mapNationalityToIso('DNK')).toBe('DK');
    expect(mapNationalityToIso('UTO')).toBe('XX');
    expect(mapNationalityToIso('XXA')).toBe('XX');
    expect(mapNationalityToIso('XXB')).toBe('XX');
    expect(mapNationalityToIso('XXC')).toBe('XX');
    expect(mapNationalityToIso('XXX')).toBe('XX');
    expect(mapNationalityToIso('Narnia')).toBeNull();
  });

  it('matches Jean / Жан via transliteration without gluing Paul and Pierre', () => {
    expect(cyrillicToLatinKey('Жан')).toBe('ZHAN');
    expect(namesMatchWithTranslit('Jean', 'Martin', 'Жан', 'Мартин')).toBe(true);
    expect(namesMatchWithTranslit('Jean-Paul', 'Martin', 'Jean-Pierre', 'Martin')).toBe(false);
  });
});
