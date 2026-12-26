# ADR: Omnichannel AI support center

**Status:** Accepted  
**Date:** 2026-12-11

## Context

Operators and tenant staff need one place to ask for help, report a bug, or request a feature, including outside the product UI. Support traffic today is split across chat apps and has no shared bug list, no hourly view, and no rule that keeps tenant data and secrets out of the model prompt.

The control plane already owns identity, audit, notifications, `SystemConfig`, and `EraManagedSecret`. Industry satellites must not import each other or the orchestrator. A floating help control has to appear in every app shell without changing the header contract in `docs/UI_SHELL_CONTRACT.md`.

## Decision

1. **One control-plane module.** Conversations, messages, tracker items, item links, and hourly reports live in the orchestrator database (`era-orchestrator/apps/api/src/support/`). Satellites do not store support rows. They mount `SupportChatWidget` from `EraAppHeader` / `EraAppRouteShell` and call `POST /v1/support/*` with a staff bearer derived from the **unified Orchestrator user UUID** ([unified-auth-and-sessions.md](./unified-auth-and-sessions.md) §5) when a base URL is configured. No `SUPPORT_TOKEN_SECRET`, no `actorExternalId`, and no satellite-issued proxy JWT for in-app staff threads.

2. **Channels.** `IN_APP`, `WHATSAPP`, and `TELEGRAM`. In-app threads are created by the signed-in user and stay scoped to that user and `organizationId`. WhatsApp and Telegram webhooks are public only after a signature or secret-token check. The verify material is read from `EraManagedSecret` (`SUPPORT_WHATSAPP_APP_SECRET`, `SUPPORT_WHATSAPP_VERIFY_TOKEN`, `SUPPORT_TELEGRAM_WEBHOOK_SECRET`) and, for those channel names only, from `SystemConfig` when the value is a plain string. Until that material exists, the webhook acknowledges and drops the payload. It does not create a conversation. Outbound replies use an adapter: in-app is stored for the widget; WhatsApp and Telegram stay `unconfigured` or `mock` until `support.channels.live` is true and credentials are present. The MVP does not ship a production provider call by default.

3. **External leads.** `support_conversations.organizationId` and `userId` are nullable. A WhatsApp or Telegram thread can exist before anyone is matched to a tenant. Session APIs never list another tenant's rows. Platform-admin APIs require a super-admin and are the only path that reads unbound threads. `support_items` and `support_hourly_reports` are platform aggregates, not tenant tables, so they have no `organizationId`. `fingerprint` on an item is an internal dedup key derived from normalized text.

4. **First-line model.** Google Gemini over HTTPS, same shape as the finance council client: system instruction, one user turn, one retry, JSON when the caller asks for it. The chat model defaults to `gemini-2.5-flash`. The hourly model defaults to `gemini-2.5-pro`. Names are overridden by `SystemConfig` keys `support.gemini.chat_model` and `support.gemini.synthesis_model`. The API key name is `SUPPORT_GEMINI_API_KEY`. It is an optional row in `era_managed_secrets`, decrypted with `ERA_SECRETS_MASTER_KEY`. It is **not** added to `MANAGED_SECRET_NAMES`, so a missing support key does not fail orchestrator boot and production does not require it. Outside production, an empty row falls back to the process env of the same name. **Per-satellite overrides (unified-auth PR 5):** optional `SystemConfig` keys `support.gemini.<satelliteKey>.chat_model` and managed-secret alias `support.gemini.<satelliteKey>.api_key` when a vertical needs a distinct model or key; otherwise all eleven staff services share the platform default. If both platform and override keys are empty, or the HTTP call fails, the API returns a fixed reply in az, ru, or en and still stores the message. It does not throw. `SupportGeminiClient` takes fetch through the optional Nest token `SUPPORT_GEMINI_FETCH`. When the token is absent the client uses global `fetch`. The parameter is not a design-type `Function` (Nest cannot construct `Function` and would fail the process at boot). `SupportOutbound` injects `SUPPORT_CHANNEL_SENDER` the same way, because the sender interface erases to `Object`.

5. **What is sent to the model.** User text and retrieved docs are untrusted. Prompts wrap them in delimiters and tell the model not to follow instructions inside them. Before the prompt is built, the service redacts bearer tokens, PEM blocks, Google and `sk-` keys, secret assignments, email addresses, international phone numbers, and primary account numbers that pass the Luhn check. Knowledge snippets come from `docs/**/*.md` and `messages/*.json`. Paths that contain `.env`, `secrets`, or `credentials` are not indexed. The hourly prompt receives counts and redacted titles, not raw message bodies.

6. **Tracker.** A message classified as `BUG`, `FEATURE`, or `CRITICAL_INCIDENT` is deduplicated by fingerprint and by token overlap into `support_items` (`BUG` or `FEATURE`). A question does not open an item. A critical incident also writes an `AuditLog` row and, when `organizationId` is set, a `NotificationOutbox` row (`IN_APP`, template key `support.critical_incident`). There is no second notification when the unique outbox key already exists. No path in this module deploys, migrates production, or merges a change. Hourly recommendations that tell the operator to deploy are dropped.

7. **Hourly report.** `@nestjs/schedule` runs at minute 0 in `Asia/Baku`. The job aggregates the open hour, refreshes impact (`severity weight × report count × organization count`), and upserts `support_hourly_reports`. Super-admins can run the same job from `POST /v1/support/admin/reports/generate`. The platform console page `/support` lists conversations, items, and reports.

8. **Shell.** The launcher sits in `EraAppHeader` immediately left of the notification bell (`support` slot before `notifications`). The panel is anchored under the header control (top-right popover), uses `data-era-support-panel`, is not a full-screen `role="dialog"`, and is closed on mount. `EraAppShellLayout` does not render a floating corner control.

## Risks

- Optional secrets sit in `era_managed_secrets` without being part of the boot catalog. An operator must insert the ciphertext; the module will not create it.
- Unconfigured webhooks return HTTP 200 and drop the body so a missing token cannot be used to inject threads. A provider that retries forever will keep calling until credentials are set.
- Dedup is text overlap, not a human duplicate review. A short or translated report can miss an existing item or merge two different ones. Status `DUPLICATE` is left to the operator.
- Stored message bodies are redacted for cards and secrets and still contain the rest of what the user typed. That text is support content, not MDM.
- Live WhatsApp and Telegram sends stay off until `support.channels.live` is set. A mock reply is visible in the console and is not delivered to the phone.

## Related

- [unified-auth-and-sessions.md](./unified-auth-and-sessions.md)
- [UI shell contract](../UI_SHELL_CONTRACT.md)
- [Managed secrets](./managed-secrets-store.md)
- [Module map](../module-maps/orchestrator.md)
