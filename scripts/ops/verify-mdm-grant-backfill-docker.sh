#!/usr/bin/env bash
# Verify MDM grant backfill bundle runs in production-style hotel image (dry-run, no DB required for --help-style env check).
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"
node scripts/ops/build-mdm-grant-backfill-bundles.mjs

echo "== hotel runner image =="
docker build -f era-hotel-pms/Dockerfile -t era-hotel-mdm-backfill-verify:local era-hotel-pms
docker run --rm era-hotel-mdm-backfill-verify:local node -e "
const fs = require('fs');
const p = '/app/scripts/ops/mdm-person-access-grant-backfill.cjs';
if (!fs.existsSync(p)) { console.error('missing bundle', p); process.exit(1); }
console.log('bundle_bytes', fs.statSync(p).size);
"

echo "== clinic runner image =="
docker build -f era-clinic/Dockerfile -t era-clinic-mdm-backfill-verify:local era-clinic
docker run --rm era-clinic-mdm-backfill-verify:local node -e "
const fs = require('fs');
const p = '/app/scripts/ops/mdm-person-access-grant-backfill.cjs';
if (!fs.existsSync(p)) { console.error('missing bundle', p); process.exit(1); }
console.log('bundle_bytes', fs.statSync(p).size);
"

echo "OK: bundles present in production-style images"