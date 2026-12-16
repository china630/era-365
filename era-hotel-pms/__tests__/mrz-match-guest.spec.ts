import { parseMrz } from '@/lib/mrz/parse';
import { matchMrzGuest } from '@/lib/mrz/match-guest';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    guest: {
      findMany: jest.fn(),
    },
  },
}));

const AZ = [
  'IAAZEAB221664790YXFST6<<<<<<<<',
  '8407085M3611199AZE<<<<<<<<<<<3',
  'SHIRINOV<<CHINGIZ<<<<<<<<<<<<<',
].join('\n');

function guest(id: string, docType: string, docNumber: string, extra?: Partial<{
  firstName: string;
  lastName: string;
  mrzNameField: string | null;
  passport: string | null;
}>) {
  return {
    id,
    firstName: extra?.firstName ?? 'Other',
    lastName: extra?.lastName ?? 'Person',
    birthDate: new Date('1990-01-01T00:00:00.000Z'),
    sex: 'MALE',
    nationality: 'AZ',
    documents: [
      {
        docType,
        docNumber,
        nationality: 'AZ',
        expiresAt: null,
        isPrimary: true,
        mrzNameField: extra?.mrzNameField ?? null,
      },
      ...(extra?.passport
        ? [
            {
              docType: 'PASSPORT',
              docNumber: extra.passport,
              nationality: 'AZ',
              expiresAt: null,
              isPrimary: true,
              mrzNameField: extra.mrzNameField ?? 'SHIRINOV<<CHINGIZ',
            },
          ]
        : []),
    ],
  };
}

describe('matchMrzGuest FIN priority', () => {
  const { prisma } = jest.requireMock('@/lib/prisma') as {
    prisma: { guest: { findMany: jest.Mock } };
  };

  beforeEach(() => {
    prisma.guest.findMany.mockReset();
  });

  it('matches the FIN before the MRZ name field and the passport number', async () => {
    prisma.guest.findMany.mockResolvedValue([
      guest('name-guest', 'PASSPORT', 'AB2216647', {
        firstName: 'Chingiz',
        lastName: 'Shirinov',
        mrzNameField: 'SHIRINOV<<CHINGIZ',
      }),
      guest('fin-guest', 'FIN', '0 yxfst6', {
        firstName: 'Someone',
        lastName: 'Else',
      }),
    ]);
    const doc = parseMrz(AZ);
    expect(doc?.personalNumber).toBe('0YXFST6');
    const match = await matchMrzGuest(doc!);
    expect(match).toEqual(expect.objectContaining({ kind: 'fin' }));
    if (match.kind === 'fin') expect(match.guest.id).toBe('fin-guest');
  });

  it('returns a list when two guests share the FIN', async () => {
    prisma.guest.findMany.mockResolvedValue([
      guest('a', 'FIN', '0YXFST6'),
      guest('b', 'NATIONAL_ID', '0yxfst6'),
    ]);
    const match = await matchMrzGuest(parseMrz(AZ)!);
    expect(match.kind).toBe('list');
    if (match.kind === 'list') {
      expect(match.guests.map((row) => row.id).sort()).toEqual(['a', 'b']);
    }
  });

  it('does not match a FIN until the check digits pass, and filters the guest query', async () => {
    prisma.guest.findMany.mockResolvedValue([
      guest('fin-guest', 'FIN', '0YXFST6'),
    ]);
    const broken = parseMrz(AZ.replace('AB22166479', 'AB22166470'));
    expect(broken?.checksOk).toBe(false);
    expect(await matchMrzGuest(broken!)).toEqual({ kind: 'none' });
    expect(prisma.guest.findMany).not.toHaveBeenCalled();
  });

  it('matches an ID card by number and does not treat the serial as a FIN', async () => {
    prisma.guest.findMany.mockResolvedValue([
      guest('card-guest', 'ID_CARD', 'AB2216647', {
        firstName: 'Other',
        lastName: 'Person',
        mrzNameField: null,
      }),
    ]);
    const doc = parseMrz(AZ);
    expect(doc?.checksOk).toBe(true);
    expect(doc?.personalNumber).toBe('0YXFST6');
    const byNumber = await matchMrzGuest(doc!);
    expect(byNumber.kind).toBe('passport');
    if (byNumber.kind === 'passport') expect(byNumber.guest.id).toBe('card-guest');
    expect(prisma.guest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ OR: expect.any(Array) }) }),
    );
  });

  it('matches an ID card by the stored MRZ name field', async () => {
    prisma.guest.findMany.mockResolvedValue([
      guest('card-guest', 'ID_CARD', 'ZZ0000000', {
        mrzNameField: 'SHIRINOV<<CHINGIZ',
      }),
    ]);
    const match = await matchMrzGuest(parseMrz(AZ)!);
    expect(match.kind).toBe('mrz');
    if (match.kind === 'mrz') expect(match.guest.id).toBe('card-guest');
  });
});
