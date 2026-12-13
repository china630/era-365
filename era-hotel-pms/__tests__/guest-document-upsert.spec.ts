jest.mock('@era/satellite-kit', () => ({
  resolveSatelliteTenantOrgId: jest.fn().mockReturnValue('test-org'),
}));

describe('guest document upsert', () => {
  it('updates the same number and does not rewrite a different passport expiry', async () => {
    const rows = [
      {
        id: 'old',
        docType: 'PASSPORT',
        docNumber: 'AA1111111',
        isPrimary: true,
        expiresAt: new Date('2020-01-01T00:00:00.000Z'),
      },
    ];
    const tx = {
      guestDocument: {
        findMany: jest.fn(async () => rows),
        update: jest.fn(async ({ where, data }: { where: { id: string }; data: { isPrimary?: boolean } }) => {
          const row = rows.find((item) => item.id === where.id);
          if (row && data.isPrimary === false) row.isPrimary = false;
          return row;
        }),
        create: jest.fn(async ({ data }: { data: { docNumber: string } }) => {
          const created = { id: 'new', ...data, isPrimary: true };
          rows.push(created as (typeof rows)[number]);
          return created;
        }),
      },
    };
    const { upsertGuestDocumentByNumber } = await import('@/lib/guest-document-sync');
    await upsertGuestDocumentByNumber(tx as never, 'g1', {
      docType: 'passport',
      docNumber: 'aa 1111111',
      expiresAt: new Date('2030-05-01T00:00:00.000Z'),
      nationality: 'DE',
      mrzNameField: 'MUSTERMANN<<ERIKA',
      isPrimary: true,
    });
    expect(tx.guestDocument.create).not.toHaveBeenCalled();
    expect(tx.guestDocument.update).toHaveBeenCalledWith({
      where: { id: 'old' },
      data: expect.objectContaining({
        docNumber: 'aa 1111111',
        nationality: 'DE',
        mrzNameField: 'MUSTERMANN<<ERIKA',
        isPrimary: true,
      }),
    });

    await upsertGuestDocumentByNumber(tx as never, 'g1', {
      docType: 'PASSPORT',
      docNumber: 'BB2222222',
      expiresAt: new Date('2032-01-01T00:00:00.000Z'),
      isPrimary: true,
    });
    expect(tx.guestDocument.update).toHaveBeenCalledWith({
      where: { id: 'old' },
      data: { isPrimary: false },
    });
    expect(tx.guestDocument.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        guestId: 'g1',
        docType: 'PASSPORT',
        docNumber: 'BB2222222',
        organizationId: 'test-org',
      }),
    });
    expect(rows.find((row) => row.id === 'old')?.expiresAt?.toISOString()).toBe('2020-01-01T00:00:00.000Z');
  });
});
