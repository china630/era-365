import { parseGuestMrz } from '../../apps/guest-app/src/mrz-parse';

const AZ = [
  'IAAZEAB221664790YXFST6<<<<<<<<',
  '8407085M3611199AZE<<<<<<<<<<<3',
  'SHIRINOV<<CHINGIZ<<<<<<<<<<<<<',
].join('\n');

describe('guest-app MRZ parser', () => {
  it('reads the AZ ID sample, including FIN and ID_CARD', () => {
    const doc = parseGuestMrz(AZ.replace(/\n/g, ''));
    expect(doc?.checksOk).toBe(true);
    expect(doc?.format).toBe('TD1');
    expect(doc?.docType).toBe('ID_CARD');
    expect(doc?.documentNumber).toBe('AB2216647');
    expect(doc?.personalNumber).toBe('0YXFST6');
    expect(doc?.lastName).toBe('Shirinov');
    expect(doc?.firstName).toBe('Chingiz');
    expect(doc?.birthDate).toBe('1984-07-08');
  });

  it('repairs a C-filler name line', () => {
    const [a, b] = AZ.split('\n');
    const doc = parseGuestMrz([a, b, 'SHIRINOVCCCHINGIZCCCCCCCCCCCCC'].join('\n'));
    expect(doc?.checksOk).toBe(true);
    expect(doc?.firstName).toBe('Chingiz');
  });
});
