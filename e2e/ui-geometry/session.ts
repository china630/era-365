import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import path from 'node:path';

function repoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 4; i += 1) {
    if (existsSync(path.join(dir, 'era-hotel-pms', 'package.json'))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error('era-hotel-pms/package.json was not found from the test working directory');
}

type SignJwt = {
  setProtectedHeader: (header: { alg: string }) => SignJwt;
  setSubject: (subject: string) => SignJwt;
  setIssuedAt: () => SignJwt;
  setExpirationTime: (exp: string) => SignJwt;
  sign: (key: Uint8Array) => Promise<string>;
};

const hotelPackage = path.join(repoRoot(), 'era-hotel-pms', 'package.json');
const require = createRequire(hotelPackage);
const { SignJWT } = require('jose') as {
  SignJWT: new (payload: Record<string, unknown>) => SignJwt;
};

/** Synthetic staff JWT. The value is never logged. */
export async function signStaffSession(): Promise<string> {
  const secret = process.env.UI_GEOMETRY_SIGNING_KEY ?? '';
  if (secret.length < 16) {
    throw new Error('UI_GEOMETRY_SIGNING_KEY must be set (min 16 chars) for geometry UI tests');
  }
  return new SignJWT({
    login: 'geometry',
    role: 'BUSINESS_OWNER',
    fullName: 'Geometry Operator',
    organizationId: '00000000-0000-4000-8000-000000000001',
    isOwner: true,
    permissions: ['screen:lab_orders'],
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('geometry-user')
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(new TextEncoder().encode(secret));
}
