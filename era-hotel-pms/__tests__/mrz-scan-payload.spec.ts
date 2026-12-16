import { parseMrz } from '@/lib/mrz/parse';
import {
  applyMrzToStayGuest,
  mrzDocumentExpired,
  mrzGuestPatch,
  mrzParseRank,
  mrzSaveNationality,
  mrzTravelDocumentBody,
} from '@/lib/mrz/scan-payload';

const AZ = [
  'IAAZEAB221664790YXFST6<<<<<<<<',
  '8407085M3611199AZE<<<<<<<<<<<3',
  'SHIRINOV<<CHINGIZ<<<<<<<<<<<<<',
].join('\n');

describe('MRZ scan payload', () => {
  it('maps Germany D<< and does not block unspecified nationality', () => {
    expect(mrzSaveNationality('D<<', '')).toBe('DE');
    expect(mrzSaveNationality('UTO', 'UTO')).toBe('XX');
    expect(mrzSaveNationality('Narnia', '')).toBeNull();
  });

  it('omits empty name, sex, and birth fields and does not send the passport number', () => {
    const doc = parseMrz(AZ)!;
    const body = mrzGuestPatch({ ...doc, middleName: '', sex: '', birthDate: '' });
    expect(body).toEqual(
      expect.objectContaining({
        firstName: 'Chingiz',
        lastName: 'Shirinov',
        nationality: 'AZ',
        nationalIdFin: '0YXFST6',
      }),
    );
    expect(body).not.toHaveProperty('middleName');
    expect(body).not.toHaveProperty('sex');
    expect(body).not.toHaveProperty('birthDate');
    expect(body).not.toHaveProperty('passportNumber');
    expect(mrzParseRank(true, 1)).toBeGreaterThan(mrzParseRank(false, 9));
  });

  it('keeps an AZ ID serial off the passport and FIN stay fields', () => {
    const doc = parseMrz(AZ)!;
    const row = applyMrzToStayGuest(
      {
        firstName: 'Old',
        middleName: 'Patronymic',
        lastName: 'Name',
        sex: 'F',
        birthDate: '1990-01-01',
        nationality: 'AZ',
        passportNo: 'KEEP',
        idCardNo: '',
      },
      { ...doc, middleName: '', sex: '' as const, birthDate: '' },
    );
    expect(row.passportNo).toBe('KEEP');
    expect(row.idCardNo).toBe('0YXFST6');
    expect(row.middleName).toBe('Patronymic');
    expect(row.sex).toBe('F');
    expect(row.birthDate).toBe('1990-01-01');
    const saved = mrzTravelDocumentBody(doc, true);
    expect(saved).toEqual(
      expect.objectContaining({
        docType: 'ID_CARD',
        docNumber: 'AB2216647',
        nationality: 'AZ',
        mrzNameField: 'SHIRINOV<<CHINGIZ',
        expiresAt: '2036-11-19',
      }),
    );
  });

  it('flags an expiry before today', () => {
    expect(mrzDocumentExpired('2012-04-15', '2026-12-13')).toBe(true);
    expect(mrzDocumentExpired('2036-11-19', '2026-12-13')).toBe(false);
    expect(mrzDocumentExpired('', '2026-12-13')).toBe(false);
  });
});
