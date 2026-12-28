-- Minimal industry staff table shape for migration smoke (Prisma default "User" mapping).
CREATE TABLE IF NOT EXISTS "User" (
  id TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  login TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  "passwordHash" TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  control_plane_user_id UUID,
  cp_employment_id TEXT
);

INSERT INTO "User" (id, "organizationId", login, email, "passwordHash", status)
VALUES (
  'sat-user-1',
  '44444444-4444-4444-8444-444444444444',
  '123456',
  NULL,
  '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
  'ACTIVE'
) ON CONFLICT (id) DO NOTHING;