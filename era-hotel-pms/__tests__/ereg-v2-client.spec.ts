import {
  EregV2Client,
  manualTwoFactorProvider,
  unavailableTwoFactorProvider,
  type EregTransport,
  type EregWireResponse,
} from '@/lib/migration/ereg-client';
import { EregPortalError } from '@/lib/migration/ereg-protocol';
import { buildSaveApplicationPayload } from '@/lib/migration/ereg-payload';
import {
  publicMigrationSettings,
  sealMigrationSettings,
  migrationSettingsBox,
} from '@/lib/migration/ereg-settings';

function scripted(steps: EregWireResponse[]): EregTransport & { sent: EregV2Client['calls'] } {
  const sent: EregV2Client['calls'] = [];
  return {
    sent,
    async send(input) {
      sent.push({ method: input.method, url: input.url, headers: input.headers, body: input.body });
      const next = steps.shift();
      if (!next) throw new Error('no scripted response');
      return next;
    },
  };
}

function json(value: unknown, setCookie?: string): EregWireResponse {
  return { status: 200, headers: setCookie ? { 'set-cookie': setCookie } : {}, body: JSON.stringify(value) };
}

describe('e-regv2 client', () => {
  it('sends CSRF on POST and custom-source on every call, then signs in with a manual code', async () => {
    const transport = scripted([
      {
        status: 200,
        headers: { 'set-cookie': 'AspNetCore.Antiforgery=abc; path=/' },
        body: '<input name="__RequestVerificationToken" type="hidden" value="csrf-1" />',
      },
      json({ Success: true, Value: 'captcha-bytes', Errors: [] }, '.AspNetCore.Cookies=session; path=/'),
      json({ Success: true, Value: { Status: 10 }, Errors: [] }),
      json({ Success: true, Value: { Status: 9 }, Errors: [] }),
      json({ Success: true, Value: [{ Id: 4, Code3a: 'AZE', Iso2: 'AZ', Name: 'Azerbaijan' }], Errors: [] }),
      json({ Success: true, Value: { ArrivalReason: [] }, Errors: [], TotalItems: 1 }),
      json({ Success: true, Value: { AppNumber: 'APP-1', Status: 2, RegistrationId: 'REG-9' }, Errors: [] }),
      json({ Success: true, Value: true, Errors: [] }),
    ]);
    const client = new EregV2Client(transport, 'https://portal.test');
    await client.bootstrapCsrf();
    expect(client.csrf).toBe('csrf-1');
    await client.getCaptcha('registrationCaptcha');
    const step1 = await client.getTwoFactorEmail({
      Username: 'desk',
      Password: 'secret-value',
      Remember: true,
      Captcha: 'captcha-bytes',
    });
    expect(step1.Value.Status).toBe(10);
    await client.signInWithProvider({
      Username: 'desk',
      Password: 'secret-value',
      Remember: true,
      Captcha: 'captcha-bytes',
      provider: manualTwoFactorProvider('654321'),
    });
    await client.getCountries();
    await client.getSystemCatalogsBatch();
    const saved = await client.saveApplication(
      buildSaveApplicationPayload({
        surname: 'Əliyev',
        givenName: 'Anar',
        nationalityId: '1',
        birthCountryId: '1',
        birthDate: '1990-01-02',
        sexCode: '1',
        livingCountryId: '1',
        fromCountryId: '2',
        arrivalReasonCode: '9',
        arrivalDate: '2026-12-13',
        stayPeriod: 90,
        applicantPersonCode: '2',
        comments: '',
        language: '1',
        documentNumber: 'P123',
        documentImages: ['aGVsbG8='],
        hasVisa: false,
        visaNumber: '',
        multiplicityCode: '',
        visaDurationOfStay: '',
        visaIssDate: '',
        visaExpDate: '',
        visaImage: '',
        dependants: [],
        addressId: '44',
        placeOfResidenceDocumentsCheck: true,
      }),
    );
    expect(saved.Success).toBe(true);
    await client.changeApplicationStatus({ Id: 'REG-9', Status: 10, TerminationDate: '13-12-2026' });

    for (const call of transport.sent) {
      expect(call.headers['custom-source']).toBe('1');
    }
    const posts = transport.sent.filter((call) => call.method === 'POST');
    expect(posts.length).toBeGreaterThan(0);
    for (const call of posts) {
      expect(call.headers.RequestVerificationToken).toBe('csrf-1');
    }
    const getCaptcha = transport.sent.find((call) => call.url.includes('GetCaptchaImage'));
    expect(getCaptcha?.headers.RequestVerificationToken).toBeUndefined();
    const signIn = transport.sent.find((call) => call.url.endsWith('/Security/SignIn') && call.method === 'POST');
    expect(signIn?.body).toContain('654321');
    expect(signIn?.headers.Cookie).toContain('AspNetCore.Antiforgery=abc');
    const save = transport.sent.find((call) => call.url.endsWith('/Main/SaveApplication'));
    const payload = JSON.parse(save?.body ?? '{}') as { Surname: string; BirthDate: string; Address: { Id: string } };
    expect(payload.Surname).toBe('ELIYEV');
    expect(payload.BirthDate).toBe('02-01-1990');
    expect(payload.Address.Id).toBe('44');
    const catalogs = transport.sent.find((call) => call.url.endsWith('/Catalog/GetSystemCatalogsBatch'));
    expect(catalogs?.body).toContain('ArrivalReason');
    const status = transport.sent.find((call) => call.url.endsWith('/Main/ChangeApplicationStatus'));
    expect(JSON.parse(status?.body ?? '{}')).toMatchObject({ Status: 10, TerminationDate: '13-12-2026' });
  });

  it('surfaces portal field errors and refuses a missing manual code', async () => {
    const transport = scripted([
      {
        status: 200,
        headers: {},
        body: '<input name="__RequestVerificationToken" value="csrf-2" />',
      },
      {
        status: 400,
        headers: {},
        body: JSON.stringify({
          Success: false,
          Value: null,
          Errors: [{ Field: 'Captcha', Message: 'Wrong captcha' }],
        }),
      },
    ]);
    const client = new EregV2Client(transport, 'https://portal.test');
    await client.bootstrapCsrf();
    await expect(
      client.getTwoFactorEmail({ Username: 'a', Password: 'b', Remember: false, Captcha: 'nope' }),
    ).rejects.toMatchObject({ errors: [{ Field: 'Captcha', Message: 'Wrong captcha' }] });
    await expect(manualTwoFactorProvider('  ').provide({ username: 'a' })).rejects.toBeInstanceOf(EregPortalError);
    await expect(unavailableTwoFactorProvider('imap').provide({ username: 'a' })).rejects.toBeInstanceOf(
      EregPortalError,
    );
  });
});

describe('migration settings seal', () => {
  it('never returns the password', () => {
    const box = migrationSettingsBox('test-key-material');
    const sealed = sealMigrationSettings(
      {
        username: 'desk',
        password: 'portal-secret',
        portalAddressId: '44',
        portalAddressLabel: 'Hotel',
        stayPeriodDays: 90,
        arrivalReasonCode: '9',
        applicantPersonCode: '2',
        notificationLanguage: '3',
      },
      null,
      box,
    );
    const pub = publicMigrationSettings(sealed, box);
    expect(pub.username).toBe('desk');
    expect(pub.passwordSet).toBe(true);
    expect(JSON.stringify(pub)).not.toContain('portal-secret');
    expect(sealed.passwordSeal).not.toContain('portal-secret');
  });
});
