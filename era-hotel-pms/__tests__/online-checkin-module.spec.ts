import { describeRouteError } from '@/lib/api-utils';
import { hotelAuthKind } from '../nest/native/public-api.manifest';
import { DEFAULT_HOTEL_POLICY } from '@/lib/services/hotel-policy.service';
import {
  OnlineCheckInError,
  assertOnlineCheckInEnabled,
  guestAutofillFromSubmission,
  hashCheckInToken,
  issueCheckInToken,
  normalizePreArrival,
  onlineCheckInHidden,
  parseDocumentMeta,
  readCheckInToken,
} from '@/lib/compliance/online-checkin';

const KEY = 'checkin-test-key';
const NOW = 1_700_000_000_000;

describe('online check-in module', () => {
  it('stays off by default and staff calls are 403', () => {
    expect(DEFAULT_HOTEL_POLICY.onlineCheckInEnabled).toBe(false);
    try {
      assertOnlineCheckInEnabled(false);
      throw new Error('expected throw');
    } catch (err) {
      expect(describeRouteError(err)).toMatchObject({
        status: 403,
        body: { code: 'ONLINE_CHECKIN_DISABLED' },
      });
    }
  });

  it('hides a disabled public link as 404', () => {
    try {
      onlineCheckInHidden();
    } catch (err) {
      expect(err).toBeInstanceOf(OnlineCheckInError);
      expect(describeRouteError(err)).toMatchObject({ status: 404 });
    }
    expect(hotelAuthKind('/api/public/online-checkin/v1.abc.def')).toBe('public');
  });

  it('signs a link, accepts pre-arrival metadata, and autofills the guest', () => {
    const token = issueCheckInToken({
      organizationId: 'org-1',
      inviteId: 'invite-1',
      expiresAt: NOW + 1000,
      key: KEY,
    });
    expect(readCheckInToken(token, KEY, NOW)).toEqual({
      organizationId: 'org-1',
      inviteId: 'invite-1',
      expiresAt: NOW + 1000,
    });
    expect(readCheckInToken(token, 'other-key', NOW)).toBeNull();
    expect(hashCheckInToken(token)).toHaveLength(64);

    const normalized = normalizePreArrival(
      {
        documentType: 'passport',
        documentNumber: 'AA1234567',
        birthDate: '1990-04-02',
        citizenship: 'de',
        arrivalTime: '15:30',
        rulesAccepted: true,
        documentMeta: { fileName: 'page.jpg', mimeType: 'image/jpeg', byteLength: 1200 },
      },
      NOW,
    );
    expect(normalized.documentLast4).toBe('4567');
    expect(guestAutofillFromSubmission(normalized)).toEqual({
      nationality: 'DE',
      birthDate: '1990-04-02',
      documentType: 'PASSPORT',
      documentNumber: 'AA1234567',
    });
    expect(JSON.stringify(normalized.documentMeta)).not.toContain('base64');
  });

  it('refuses document bytes and missing consent', () => {
    expect(() =>
      parseDocumentMeta({ fileName: 'a.jpg', mimeType: 'image/jpeg', byteLength: 1, content: 'abc' }),
    ).toThrow(OnlineCheckInError);
    expect(() =>
      normalizePreArrival(
        {
          documentType: 'PASSPORT',
          documentNumber: 'AA1234567',
          birthDate: '1990-04-02',
          citizenship: 'DE',
          arrivalTime: '15:30',
          rulesAccepted: false,
        },
        NOW,
      ),
    ).toThrow(OnlineCheckInError);
  });
});
