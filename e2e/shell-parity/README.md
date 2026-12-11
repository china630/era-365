# Shell parity gate

`npm run qa:shell` measures every web UI against `docs/UI_SHELL_CONTRACT.md`. One app: `npm run qa:shell -- --project=logistics`.

The runner generates `AUTH_JWT_SECRET` in memory for that process. Nothing secret is written to disk.

`UPDATE_ALLOWLIST=1` rewrites `allowlist/<app>.json` from the current misses. A listed miss that now matches the contract fails until the entry is deleted.

API GETs are mocked as JSON. A GET with `Accept: text/event-stream`, or any GET under `/api/realtime/`, is answered `200` with `Content-Type: text/event-stream; charset=utf-8` and an idle comment (`: ok`) plus `retry: 86400000`, so Chromium's `EventSource` does not log a MIME error or reconnect during the shot. Production SSE handlers are unchanged.

CI runs the same command as a blocking job (no `continue-on-error`). Servers are `next dev`, one app at a time, Playwright `--workers=1`.
