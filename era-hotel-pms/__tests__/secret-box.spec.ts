import { decryptSecret, encryptSecret } from '@/lib/crypto/secret-box';
import { replaceManagedSecretsSnapshot, resetManagedSecretsForTests } from '@era/satellite-kit/secrets';

const DEDICATED = 'unit-test-hotel-secret-box-key-32'; // secrets-scan:allow test fixture
const SESSION = 'unit-test-hotel-auth-jwt-secret-32'; // secrets-scan:allow test fixture

describe('hotel secret box key', () => {
  const prevNode = process.env.NODE_ENV;
  const prevBox = process.env.HOTEL_SECRET_BOX_KEY;
  const prevAuth = process.env.AUTH_JWT_SECRET;

  afterEach(() => {
    resetManagedSecretsForTests();
    restore('NODE_ENV', prevNode);
    restore('HOTEL_SECRET_BOX_KEY', prevBox);
    restore('AUTH_JWT_SECRET', prevAuth);
  });

  it('requires HOTEL_SECRET_BOX_KEY in production and ignores AUTH_JWT_SECRET', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.HOTEL_SECRET_BOX_KEY;
    process.env.AUTH_JWT_SECRET = SESSION;
    expect(() => encryptSecret('channel-token')).toThrow(
      /HOTEL_SECRET_BOX_KEY is required in production/,
    );
  });

  it('rejects a placeholder HOTEL_SECRET_BOX_KEY in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.HOTEL_SECRET_BOX_KEY = 'CHANGE_ME_generate_with_openssl_rand_base64_32';
    expect(() => encryptSecret('channel-token')).toThrow(
      /HOTEL_SECRET_BOX_KEY is required in production/,
    );
  });

  it('round-trips with the dedicated key in production', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.HOTEL_SECRET_BOX_KEY;
    replaceManagedSecretsSnapshot(
      new Map([
        [
          'HOTEL_SECRET_BOX_KEY',
          {
            value: DEDICATED,
            previous: null,
            previousValidUntilMs: null,
            rotatedAt: null,
          },
        ],
      ]),
    );
    const payload = encryptSecret('channel-token');
    expect(decryptSecret(payload)).toBe('channel-token');
  });

  it('keeps the dev fallback when the dedicated key is unset', () => {
    process.env.NODE_ENV = 'test';
    delete process.env.HOTEL_SECRET_BOX_KEY;
    process.env.AUTH_JWT_SECRET = SESSION;
    const payload = encryptSecret('channel-token');
    expect(decryptSecret(payload)).toBe('channel-token');
    delete process.env.AUTH_JWT_SECRET;
    expect(decryptSecret(payload)).toBeNull();
  });
});

function restore(name: 'NODE_ENV' | 'HOTEL_SECRET_BOX_KEY' | 'AUTH_JWT_SECRET', value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
