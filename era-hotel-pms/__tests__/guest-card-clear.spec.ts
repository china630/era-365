jest.mock('@era/satellite-kit', () => ({
  linkPersonIdentity: jest.fn().mockResolvedValue({ globalPersonId: 'person-1' }),
  getPersonOpsProfile: jest.fn().mockResolvedValue(null),
  satelliteOrganizationId: jest.fn().mockReturnValue('test-org'),
  resolveSatelliteTenantOrgId: jest.fn().mockReturnValue('test-org'),
  enterSatelliteTenant: jest.fn(),
  normalizePersonPhone: ({ raw }: { raw: string | null }) => {
    const value = String(raw ?? '').trim();
    if (!value) return { status: 'empty', display: '', e164: null, reasonKey: 'empty' };
    return { status: 'unchanged', display: value, e164: null, reasonKey: 'unchanged' };
  },
}));

jest.mock('@/lib/services/share-assignment.service', () => ({
  assertGuestGenderChangeAllowed: jest.fn(),
}));

jest.mock('@/lib/services/guest-name-sync.service', () => ({
  syncGuestNameToOpenStays: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/lib/prisma', () => ({
  prisma: {
    guest: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    guestDocument: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'doc-1' }),
      update: jest.fn(),
    },
    guestContact: {
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    reservation: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));

const guest = {
  id: 'g1',
  fullName: 'Chingiz Vali Shirinov',
  firstName: 'Chingiz',
  middleName: 'Vali',
  lastName: 'Shirinov',
  nationality: 'AZ',
  phone: '+994501112233',
  sex: 'MALE',
  birthDate: new Date('1984-07-08T00:00:00.000Z'),
  globalPersonId: 'person-1',
  isLocked: false,
};

describe('guest card clear and pre-write checks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const { prisma } = jest.requireMock('@/lib/prisma') as {
      prisma: { guest: { findUnique: jest.Mock; update: jest.Mock } };
    };
    prisma.guest.findUnique.mockResolvedValue(guest);
    prisma.guest.update.mockResolvedValue(guest);
  });

  it('clears middleName and drops the patronymic from fullName', async () => {
    const { prisma } = jest.requireMock('@/lib/prisma') as {
      prisma: { guest: { update: jest.Mock } };
    };
    const { patchGuestFull } = await import('@/lib/services/guest-full.service');
    await patchGuestFull('g1', { middleName: null });
    expect(prisma.guest.update).toHaveBeenCalledWith({
      where: { id: 'g1' },
      data: expect.objectContaining({
        middleName: null,
        fullName: 'Chingiz Shirinov',
      }),
    });
  });

  it('checks gender before any MDM or document write', async () => {
    const events: string[] = [];
    const kit = jest.requireMock('@era/satellite-kit') as {
      linkPersonIdentity: jest.Mock;
    };
    const gender = jest.requireMock('@/lib/services/share-assignment.service') as {
      assertGuestGenderChangeAllowed: jest.Mock;
    };
    const { prisma } = jest.requireMock('@/lib/prisma') as {
      prisma: { guestDocument: { create: jest.Mock } };
    };
    gender.assertGuestGenderChangeAllowed.mockImplementation(async () => {
      events.push('gender');
    });
    kit.linkPersonIdentity.mockImplementation(async () => {
      events.push('mdm');
      return { globalPersonId: 'person-1' };
    });
    prisma.guestDocument.create.mockImplementation(async () => {
      events.push('doc');
      return { id: 'doc-1' };
    });
    const { patchGuestFull } = await import('@/lib/services/guest-full.service');
    await patchGuestFull('g1', { sex: 'FEMALE', nationalIdFin: '0YXFST6' });
    expect(events).toEqual(['gender', 'mdm', 'doc']);

    gender.assertGuestGenderChangeAllowed.mockRejectedValue(new Error('share locked'));
    kit.linkPersonIdentity.mockClear();
    prisma.guestDocument.create.mockClear();
    await expect(patchGuestFull('g1', { sex: 'FEMALE', nationalIdFin: '0YXFST6' })).rejects.toThrow(
      'share locked',
    );
    expect(kit.linkPersonIdentity).not.toHaveBeenCalled();
    expect(prisma.guestDocument.create).not.toHaveBeenCalled();
  });

  it('clears phone contacts when the guest phone is cleared', async () => {
    const { prisma } = jest.requireMock('@/lib/prisma') as {
      prisma: {
        guest: { update: jest.Mock };
        guestContact: { updateMany: jest.Mock };
      };
    };
    const { patchGuestFull } = await import('@/lib/services/guest-full.service');
    await patchGuestFull('g1', { phone: null });
    expect(prisma.guest.update).toHaveBeenCalledWith({
      where: { id: 'g1' },
      data: expect.objectContaining({ phone: null }),
    });
    expect(prisma.guestContact.updateMany).toHaveBeenCalledWith({
      where: { guestId: 'g1', kind: { in: ['MOBILE', 'PHONE', 'WHATSAPP'] } },
      data: { value: '' },
    });
  });
});
