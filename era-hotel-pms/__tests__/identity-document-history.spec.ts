import { appendIdentityDocument, attachIdentityScan, currentDocument } from '@/lib/identity/document-history';
import { identityScanKey, prepareIdentityScan, SCAN_MAX_BYTES } from '@/lib/identity/scan-policy';

describe('MDM identity document history and scan compression', () => {
  it('keeps the previous passport when a new current document is recorded', () => {
    const first = appendIdentityDocument([], {
      id: 'doc-1',
      personId: 'person-1',
      kind: 'PASSPORT',
      issuingCountry: 'tr',
      birthCountry: 'tr',
      livingCountry: 'az',
      issuingAuthority: 'Ankara',
      issuingOrganisation: 'MOI',
      issuedOn: '2016-01-01',
      expiresOn: '2026-01-01',
      series: null,
      number: 'OLD',
    });
    const next = appendIdentityDocument(first, {
      id: 'doc-2',
      personId: 'person-1',
      kind: 'PASSPORT',
      issuingCountry: 'TR',
      birthCountry: 'TR',
      livingCountry: 'AZ',
      issuingAuthority: 'Istanbul',
      issuingOrganisation: 'MOI',
      issuedOn: '2024-02-02',
      expiresOn: '2034-02-02',
      series: null,
      number: 'NEW',
    });
    expect(currentDocument(next, 'PASSPORT')?.id).toBe('doc-2');
    expect(next.find((row) => row.id === 'doc-1')?.isCurrent).toBe(false);
    expect(next).toHaveLength(2);

    const key = identityScanKey({
      organizationId: 'org-1',
      personOrGuestId: 'person-1',
      scanId: 'scan-1',
      contentType: 'image/jpeg',
    });
    const withScan = attachIdentityScan(next, 'doc-2', {
      id: 'scan-1',
      pageIndex: 0,
      role: 'PAGE',
      storageKey: key,
      contentType: 'image/jpeg',
      byteSize: 1200,
      sha256: 'abc',
    });
    expect(currentDocument(withScan, 'PASSPORT')?.scans).toHaveLength(1);
    expect(JSON.stringify(withScan)).not.toContain('base64');
    expect(() =>
      attachIdentityScan(withScan, 'doc-2', {
        id: 'scan-2',
        pageIndex: 1,
        role: 'PAGE',
        storageKey: 'guest-uploads/raw.jpg',
        contentType: 'image/jpeg',
        byteSize: 10,
        sha256: 'nope',
      }),
    ).toThrow(/MDM document store/);
  });

  it('rejects PDF and shrinks an oversized image through the encoder', async () => {
    await expect(
      prepareIdentityScan(
        { bytes: Buffer.from('%PDF-1.4'), contentType: 'application/pdf', fileName: 'visa.pdf' },
        async () => null,
      ),
    ).rejects.toMatchObject({ code: 'PDF_NEEDS_IMAGE' });

    const huge = Buffer.alloc(SCAN_MAX_BYTES + 50, 1);
    const prepared = await prepareIdentityScan(
      { bytes: huge, contentType: 'image/png' },
      async (_bytes, _type, quality) => ({
        bytes: Buffer.alloc(quality < 0.6 ? 1000 : SCAN_MAX_BYTES + 10, 2),
        contentType: 'image/jpeg' as const,
      }),
    );
    expect(prepared.byteSize).toBe(1000);
    expect(prepared.contentType).toBe('image/jpeg');
    expect(prepared.byteSize).toBeLessThanOrEqual(SCAN_MAX_BYTES);
  });
});
