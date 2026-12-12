jest.mock('@era/satellite-kit', () => ({
  linkPersonIdentity: jest.fn().mockResolvedValue({ globalPersonId: 'person-1' }),
  getPersonOpsProfile: jest.fn().mockResolvedValue(null),
  satelliteOrganizationId: jest.fn().mockReturnValue('test-org'),
  resolveSatelliteTenantOrgId: jest.fn().mockReturnValue('test-org'),
  enterSatelliteTenant: jest.fn(),
  normalizePersonPhone: ({ raw }: { raw: string }) => {
    const value = String(raw ?? '').trim();
    if (!value) return { status: 'empty', display: '', e164: null, reasonKey: 'empty' };
    return { status: 'unchanged', display: value, e164: null, reasonKey: 'unchanged' };
  },
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    guest: {
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    guestDocument: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'doc-1' }),
      update: jest.fn(),
    },
    guestContact: { findFirst: jest.fn() },
    reservation: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));

describe('guest FIN document on update', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('updateGuest writes nationalIdFin onto GuestDocument and keeps a different ID card serial', async () => {
    const { prisma } = jest.requireMock('@/lib/prisma') as {
      prisma: {
        guest: { findUnique: jest.Mock; update: jest.Mock };
        guestDocument: { findMany: jest.Mock; create: jest.Mock };
      };
    };
    const guest = {
      id: 'g1',
      fullName: 'Chingiz Shirinov',
      firstName: 'Chingiz',
      middleName: null,
      lastName: 'Shirinov',
      nationality: 'AZ',
      phone: null,
      sex: 'MALE',
      birthDate: new Date('1984-07-08T00:00:00.000Z'),
      globalPersonId: 'person-1',
      isLocked: false,
    };
    prisma.guest.findUnique.mockResolvedValue(guest);
    prisma.guest.update.mockResolvedValue(guest);
    prisma.guestDocument.findMany.mockResolvedValue([
      { id: 'card', docType: 'ID_CARD', docNumber: 'AB2216647' },
    ]);

    const { patchGuestFull } = await import('@/lib/services/guest-full.service');
    await patchGuestFull('g1', { nationalIdFin: '0YXFST6' });

    expect(prisma.guestDocument.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        guestId: 'g1',
        docType: 'FIN',
        docNumber: '0YXFST6',
      }),
    });
    expect(prisma.guest.update).toHaveBeenCalled();
  });
});
