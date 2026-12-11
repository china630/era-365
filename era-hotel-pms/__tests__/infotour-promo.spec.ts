import { adjustInfotourDeskCharge, importPromoRoomingList, releaseDuePromoAllotments } from '@/lib/services/infotour-promo.service';
import { recordHotelAudit } from '@/lib/satellite-audit';
import {
  buildPromoGroupEnvelope,
  chargeRoleFromSystemRole,
  parseRoomingCsv,
  parseRoomingSheet,
  postTourReport,
  routeInfotourCharge,
  shouldReleaseUnusedRooms,
  type InfotourVariant,
} from '@/lib/services/infotour-variant';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    hotelSellablePackage: { findFirst: jest.fn(), findMany: jest.fn() },
    reservationGroup: { findFirst: jest.fn() },
    roomType: { findFirst: jest.fn() },
    ratePlan: { findFirst: jest.fn() },
    allotmentBlockLine: { findMany: jest.fn(), update: jest.fn() },
    reservation: { findMany: jest.fn() },
  },
}));

jest.mock('@/lib/satellite-audit', () => ({
  recordHotelAudit: jest.fn(async () => undefined),
}));

jest.mock('@/lib/request-organization', () => ({
  requestOrganizationId: () => 'org-1',
}));

import { prisma } from '@/lib/prisma';

const standard: InfotourVariant = {
  code: 'INFOTOUR-STANDARD',
  name: 'Standard',
  family: 'INFOTUR',
  maxNights: 2,
  includedProcedureCount: 4,
  chargeMode: 'TARIFF',
  compReason: null,
  extrasPayer: 'STAY',
  autoReleaseHours: null,
  contentSourceCode: null,
};

const promo: InfotourVariant = {
  ...standard,
  code: 'INFOTOUR-PROMO',
  name: 'Promo',
  chargeMode: 'COMPLIMENTARY',
  compReason: 'promo-group',
  extrasPayer: 'GUEST',
  autoReleaseHours: 24,
  contentSourceCode: 'INFOTOUR-STANDARD',
  includedProcedureCount: 4,
};

describe('infotour promo variants', () => {
  it('posts package content as complimentary and extras to the guest', () => {
    expect(routeInfotourCharge(promo, 'ROOM', 80)).toMatchObject({
      amount: 0,
      listAmount: 80,
      billingMode: 'COMP',
      compReason: 'promo-group',
      folio: 'STAY',
    });
    expect(routeInfotourCharge(promo, 'MEAL', 25)).toMatchObject({ amount: 0, billingMode: 'COMP' });
    expect(routeInfotourCharge(promo, 'PROCEDURE', 40)).toMatchObject({ amount: 0, listAmount: 40 });
    expect(routeInfotourCharge(promo, 'MINIBAR', 12)).toEqual({
      folio: 'GUEST',
      amount: 12,
      listAmount: 12,
      billingMode: 'NORMAL',
      compReason: null,
    });
    expect(routeInfotourCharge(standard, 'ROOM', 80)).toMatchObject({
      amount: 80,
      billingMode: 'NORMAL',
      folio: 'STAY',
    });
  });

  it('reports complimentary cost and guest-paid extras', () => {
    const report = postTourReport([
      { role: 'ROOM', listAmount: 80, postedAmount: 0, folio: 'STAY' },
      { role: 'MEAL', listAmount: 25, postedAmount: 0, folio: 'STAY' },
      { role: 'PROCEDURE', listAmount: 40, postedAmount: 0, folio: 'STAY' },
      { role: 'MINIBAR', listAmount: 12, postedAmount: 12, folio: 'GUEST' },
      { role: 'BAR', listAmount: 9, postedAmount: 9, folio: 'GUEST' },
    ]);
    expect(report).toEqual({
      compRoom: 80,
      compMeals: 25,
      compProcedures: 40,
      extrasPaidByGuests: 21,
    });
  });

  it('releases unused rooms inside the cutoff and keeps picked rooms', () => {
    const arrival = new Date('2026-10-16T10:00:00+04:00');
    const early = new Date('2026-10-15T09:00:00+04:00');
    const due = new Date('2026-10-15T11:00:00+04:00');
    expect(
      shouldReleaseUnusedRooms({
        arrivalAt: arrival,
        now: early,
        autoReleaseHours: 24,
        held: 10,
        picked: 4,
      }).release,
    ).toBe(false);
    expect(
      shouldReleaseUnusedRooms({
        arrivalAt: arrival,
        now: due,
        autoReleaseHours: 24,
        held: 10,
        picked: 4,
      }),
    ).toEqual({ release: true, nextHeld: 4 });
  });

  it('builds a group and allotment envelope with the shared group code', () => {
    expect(
      buildPromoGroupEnvelope({
        groupCode: ' GRP-9 ',
        name: ' Promo ',
        validFrom: '2026-10-16',
        validTo: '2026-10-17',
        lines: [{ roomTypeCode: 'DBL', quantity: 12 }],
        ratePlanCode: 'INFOTOUR-PROMO',
      }),
    ).toMatchObject({
      groupCode: 'GRP-9',
      lines: [{ roomTypeCode: 'DBL', quantity: 12, ratePlanCode: 'INFOTOUR-PROMO' }],
    });
  });

  it('imports a rooming list and asks the clinic bridge to place the group', async () => {
    const csv = 'name,passport,phone,room type\nAda Lovelace,AA123,050,DBL\n';
    expect(parseRoomingCsv(csv)).toEqual([
      { name: 'Ada Lovelace', passport: 'AA123', phone: '050', roomType: 'DBL' },
    ]);
    (prisma.hotelSellablePackage.findFirst as jest.Mock).mockResolvedValue(promo);
    (prisma.reservationGroup.findFirst as jest.Mock).mockResolvedValue({ id: 'group-1' });
    (prisma.roomType.findFirst as jest.Mock).mockResolvedValue({ id: 'rt-1' });
    (prisma.ratePlan.findFirst as jest.Mock).mockResolvedValue({ id: 'rp-1' });
    const createStay = jest.fn(async () => ({ reservationId: 'res-1', guestKey: 'guest-1' }));
    const notifyClinic = jest.fn(async () => ({ skipped: false, placed: 1 }));
    const result = await importPromoRoomingList({
      groupCode: 'GRP-9',
      variantCode: 'INFOTOUR-PROMO',
      csvText: csv,
      checkInDate: new Date('2026-10-16T12:00:00+04:00'),
      checkOutDate: new Date('2026-10-17T12:00:00+04:00'),
      createStay,
      notifyClinic,
    });
    expect(result.created).toBe(1);
    expect(result.errors).toEqual([]);
    expect(createStay).toHaveBeenCalledWith(
      expect.objectContaining({
        billingMode: 'COMP',
        groupCode: 'GRP-9',
        ratePlanId: 'rp-1',
        row: expect.objectContaining({ passport: 'AA123', roomType: 'DBL' }),
      }),
    );
    expect(notifyClinic).toHaveBeenCalledWith(
      expect.objectContaining({
        groupCode: 'GRP-9',
        members: [expect.objectContaining({ displayName: 'Ada Lovelace', hotelReservationId: 'res-1' })],
      }),
    );
    const payload = notifyClinic.mock.calls[0][0] as { members: Array<Record<string, unknown>> };
    expect(payload.members[0]).not.toHaveProperty('passport');
  });

  it('reads an xlsx rooming sheet with the same columns', async () => {
    const ExcelJS = (await import('exceljs')).default;
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('rooming');
    sheet.addRow(['name', 'passport', 'phone', 'room type']);
    sheet.addRow(['Grace Hopper', '', '051', 'SGL']);
    const buffer = Buffer.from(await book.xlsx.writeBuffer());
    await expect(parseRoomingSheet(buffer)).resolves.toEqual([
      { name: 'Grace Hopper', passport: null, phone: '051', roomType: 'SGL' },
    ]);
  });

  it('keeps board and procedures complimentary and sends minibar to the guest folio', async () => {
    expect(chargeRoleFromSystemRole('BOARD', 'BRD')).toBe('MEAL');
    expect(chargeRoleFromSystemRole('FOOD', 'REST')).toBe('FNB');
    expect(chargeRoleFromSystemRole('MINIBAR', 'MB')).toBe('MINIBAR');
    expect(chargeRoleFromSystemRole('PROCEDURE', 'PRC')).toBe('PROCEDURE');
    (prisma.hotelSellablePackage.findFirst as jest.Mock).mockResolvedValue({
      ...promo,
      ratePlanId: 'rp-promo',
    });
    const room = await adjustInfotourDeskCharge({
      ratePlanId: 'rp-promo',
      systemRole: 'ROOM',
      code: 'ROOM',
      description: 'Night',
      amount: 80,
    });
    expect(room).toMatchObject({ amount: 0, adjustmentReason: 'promo-group; list=80.00' });
    const bar = await adjustInfotourDeskCharge({
      ratePlanId: 'rp-promo',
      systemRole: 'MINIBAR',
      code: 'MB',
      description: 'Water',
      amount: 12,
      folioType: 'COMPANY',
    });
    expect(bar).toEqual({ amount: 12, folioType: 'GUEST', adjustmentReason: undefined });
  });

  it('releases unused promo rooms once and audits the block', async () => {
    const line = {
      id: 'line-1',
      allotmentBlockId: 'block-1',
      roomTypeId: 'rt-1',
      ratePlanId: 'rp-promo',
      quantity: 10,
      allotmentBlock: {
        id: 'block-1',
        code: 'GRP-9',
        validFrom: new Date('2026-10-16T00:00:00.000Z'),
      },
    };
    (prisma.hotelSellablePackage.findMany as jest.Mock).mockResolvedValue([
      { ratePlanId: 'rp-promo', autoReleaseHours: 24 },
    ]);
    (prisma.allotmentBlockLine.findMany as jest.Mock).mockImplementation(async () => [
      { ...line, quantity: line.quantity },
    ]);
    (prisma.reservation.findMany as jest.Mock).mockResolvedValue([
      { roomTypeId: 'rt-1', group: { allotmentBlockId: 'block-1' } },
      { roomTypeId: 'rt-1', group: { allotmentBlockId: 'block-1' } },
      { roomTypeId: 'rt-1', group: { allotmentBlockId: 'block-1' } },
      { roomTypeId: 'rt-1', group: { allotmentBlockId: 'block-1' } },
    ]);
    (prisma.allotmentBlockLine.update as jest.Mock).mockImplementation(async () => {
      line.quantity = 4;
      return line;
    });
    const due = new Date('2026-10-15T14:00:00+04:00');
    await expect(releaseDuePromoAllotments(due)).resolves.toEqual({ updated: 1, codes: ['GRP-9'] });
    await expect(releaseDuePromoAllotments(due)).resolves.toEqual({ updated: 0, codes: [] });
    expect(prisma.allotmentBlockLine.update).toHaveBeenCalledTimes(1);
    expect(recordHotelAudit).toHaveBeenCalledTimes(1);
    expect(recordHotelAudit).toHaveBeenCalledWith(
      { userId: null },
      'AllotmentBlock',
      'block-1',
      'AUTO_RELEASE',
      expect.objectContaining({ code: 'GRP-9' }),
    );
  });
});
