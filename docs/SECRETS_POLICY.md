# ERA secrets policy

Short policy for passwords, PINs, tokens, and keys. Details and work packages: `docs/era-secrets-scrub-cursor-prompt.md`.

## Where secrets live

| Kind | Location |
|------|----------|
| Runtime (staging/prod) | Host / droplet `.env` (never committed). `docker-compose*.yml` requires each secret with `${KEY:?KEY is required}` — no public default and no cross-secret fallback. `HOTEL_SECRET_BOX_KEY` must not fall back to `AUTH_JWT_SECRET`. |
| Local bootstrap | Generated into git-ignored `tmp/era-local-credentials.md` by `tools/bootstrap-local.mjs` / satellite-kit helpers. |
| CI per-run passwords | Generated in the job (`openssl rand`), masked (`::add-mask::`), exported to `$GITHUB_ENV` (e.g. design-regression). |
| Staff PIN at rest (CP) | `WorkforceEmployment.satelliteStaffPinHash` only (scrypt). Plaintext column is legacy until backfill clears it. |
| Staff PIN in events | `STAFF_PROVISIONED.payload.pinHash` — not plaintext `pin` for new jobs. |
| Kiosk / nurse admin | `EXPO_PUBLIC_KIOSK_PIN_HASH` / `BuildConfig.ADMIN_PIN_HASH` (hash only; never plaintext in repo). |

Never put a real password, PIN, token, API key, private key, or connection string with credentials in code, docs, fixtures, examples, workflows, or comments.

## Placeholders and generation

- Root `.env.example` and `.env.production.example` list secret key names with empty values. Other tracked `*.example` files use placeholders such as `CHANGE_ME_generate_with_openssl_rand_hex_32` (suffix matches format: hex_32, base64_32, uuid, password_16).
- Comment next to the key: `# generate: openssl rand -hex 32` (or matching generator).
- Management bootstrap: set `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD` (min 12). Demo satellites may also read `ECOSYSTEM_DEMO_PASSWORD`.
- Staff PIN: operator sets it or uses **Generate PIN** in Workforce UI — no autofill default.
- Lab café owner / floor PINs: env `LAB_DEMO_OWNER_PASSWORD`, `LAB_DEMO_CASHIER_PIN`, `LAB_DEMO_WAITER_PIN` (or local credentials file) — never literals in source.

## Scanners

| Command / tool | Role |
|----------------|------|
| `npm run secrets:scan` | Fingerprints of known scrubbed values (`scripts/secrets-scrub/known-fingerprints.json`) plus generic key=literal patterns. |
| `npm run secrets:scan:local` | Exact match against local captured values (git-ignored). |
| gitleaks | Class patterns via `.gitleaks.toml` (no known plaintext values in the allowlist config). CI must use `--redact`. |
| `npm run check:client-bundle` / `scripts/check-client-bundle-secrets.mjs` | After `next build`, scans client chunks for known fingerprint hits. |

Allow a line only with `// secrets-scan:allow <reason>` (or `# secrets-scan:allow …`) when the match is a non-secret test vector (e.g. weak-PIN policy probe, synthetic hash shape).

## WP5 deploy order (staff PIN hash)

1. Deploy **satellites** that accept `pinHash` and do not require plaintext `pin` for new users.
2. Deploy **control plane** code + migration `20261206180000_workforce_staff_pin_hash`.
3. Run `npm run db:backfill-staff-pin-hash -- --apply` (dry-run first without `--apply`).
4. DevOps: purge old Redis jobs in `era-satellite-events` / `era-satellite-fanout` that still carry plaintext `pin`.

## Caveat — git history and public images

Cleaning the working tree and HEAD does **not** remove old values from:

- git history (prior commits remain until the repository is private / history rewritten by owners);
- already-published **public** GHCR images that baked env defaults or seed passwords.

Until the GitHub repository and GHCR are private (or images are rotated after scrub), treat historical commits and old tags as still containing the former defaults. This policy does not promise history rewrite or image recall.
