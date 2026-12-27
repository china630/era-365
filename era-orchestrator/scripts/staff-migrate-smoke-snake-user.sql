-- Snake_case User table (logistics / construction / CRM / auto / wholesale shape).
CREATE TABLE IF NOT EXISTS "User" (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  login TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  role_id TEXT NOT NULL DEFAULT 'role',
  control_plane_user_id UUID,
  cp_employment_id TEXT
);

INSERT INTO "User" (id, organization_id, login, email, password_hash, status)
VALUES (
  'log-user-1',
  '44444444-4444-4444-8444-444444444444',
  'driver1',
  NULL,
  '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
  'ACTIVE'
) ON CONFLICT (id) DO NOTHING;