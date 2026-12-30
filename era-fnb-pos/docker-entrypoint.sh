#!/bin/sh
set -e
cd /app
if [ -f prisma/schema.prisma ]; then
  npx prisma generate 2>/dev/null || true
  if ! npx prisma migrate deploy; then
    echo "F&B prisma migrate deploy failed — refusing db push fallback (staff_outlet_access backfill requires migrations)" >&2
    exit 1
  fi
  node scripts/cloud/fnb-staff-outlet-post-migrate.mjs || exit 1
fi
exec "$@"
