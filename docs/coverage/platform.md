# Coverage — platform

Update **this** file when a platform capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## Shared ops UI shell · desktop root rem scale

| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| CP-UI-SHELL-02 | Desktop 80% density via `html` rem root (12.8px), not CSS `zoom` | Y all industry + finance + orch ops shells import `@era/satellite-kit/ui/era-desktop-root-scale.css`; `body { font-size: 1rem }`; `lint:no-text-px` | — | API | `docs/UI_SHELL_CONTRACT.md`; ADR `docs/adr/era-desktop-root-rem-scale.md`; shell-parity contract `12.8/16`. Typography rem migration; hotel room plan rem layout; finance bespoke `Sidebar.tsx` nav `text-base`. **Actor columns unchanged** on other capability rows. Not SHIPPED — no PRD AC / negative path → not Scaffold ✅. Gate `qa:shell` updated; sell/editions untouched. **2026-12-28** |

## Industry satellites · FX (indirect)


---

## Production calendar (reference data)


---

## Shared AI guardrails library (`@era/ai-guardrails`)

| ID | Capability | OpsUI | SatAdmin | OrgOwner | SuperAdmin | Status | Blocker |
|----|------------|-------|----------|----------|------------|--------|---------|
| PLAT-AI-GUARD-01 | Five-layer AI guardrails package (`packages/ai-guardrails`): input/external/routing/action/output, `shadow`/`enforce`, PII+Presidio adapters, unit negatives | — | — | — | — | HEADLESS | **2026-12-26** PR #219 — library + jest (131). **2026-12-26** PR #221 — orchestrator support `shadow` wiring + `support-guardrails*.spec.ts`. **2026-12-26** PR #5 / [#226](https://github.com/china630/era-365/pull/226) — `presidio_names` unified Latin+Azerbaijani+Cyrillic word match (role-prefix skip, product phrase allowlist); jest **137**; support `AI_GUARDRAILS_MODE` + `enforce` + input heavy-layer fail-closed. CRM `llm_assist` PR #7 default `enforce` + `draft_only` (no `auto_send`). AC-PLAT-AI-GUARD 🟡. No UAT-SMOKE. Presidio/classifier HTTP still off until infra. |

## Shared AI agent memory library (`@era/ai-agent-memory`)

| ID | Capability | OpsUI | SatAdmin | OrgOwner | SuperAdmin | Status | Blocker |
|----|------------|-------|----------|----------|------------|--------|---------|
| PLAT-AI-MEMORY-01 | Agent memory package (`packages/ai-agent-memory`): episodic/semantic/procedural contracts, tenant scope, PII scrub via `@era/ai-guardrails`, `PgVectorMemoryStore` + CI-safe migration (`embedding_data` fallback) | — | — | — | — | HEADLESS | **2026-12-26** PR #4 / [#223](https://github.com/china630/era-365/pull/223) — jest **19**: tenant/PII on all write fields (incl. SOP `approvedBy`/`scenarioCode`), org-scoped `pruneExpired`, surface isolation, pgvector probe. **2026-12-26** PR #5 / [#226](https://github.com/china630/era-365/pull/226) — orchestrator `MemoryReader`/`MemoryWriter` (`surface: SUPPORT`); per-org episodic on tracker close; embedder **384** (migration `vector(384)`); platform semantic (`organizationId` null) read-only. Prod Postgres `pgvector/pgvector:1.0.0-pg16-trixie` with DevOps. AC-PLAT-AI-MEMORY 🟡 out of BE rollup. |

---

## Industry VÖEN preview (platform gateway target; legacy Finance BFF pre-W2)

| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| IND-VOEN-01 | VoenLookupField + `/api/counterparties/voen-preview` | Y | Y | SHIPPED | DH-006 hub; live e-taxes BLOCKED. **2026-12-10** the hotel route is native Nest and still passes the request URL into the preview helper. Stays SHIPPED. |

### era-crm v3.0


### era-crm integrations & sales hygiene (planned wave)


ADR index: [docs/adr/crm/README.md](../adr/crm/README.md) · party: [crm/crm-lead-party-model-and-prospect-import](../adr/crm/crm-lead-party-model-and-prospect-import.md)

---

## Other industry satellites

Modal CRUD audit (LOCAL_UAT §5): **Partial** for FB, Ret, Log, Con, CRM, Auto, Cli (pre-this-PR), Who. See per-app DELIVERY `[~]` rows.

**era-bank-core:** L1 kernel = **HEADLESS** (no UI). **era-bank** ops satellite UI = **API / playbook 🟡** (teller back-office, BFF-only — no local ledger; not product GA). **era-bank-dbo** = customer channel (separate UX standard).

**`@era/fiscal` Omnitech F4 (2026-12-22):** OmniCashier API v2 driver lives only in `packages/era-fiscal`. Live certified KKM stays STUB/VENDOR until field hardware UAT. Satellites remain vendor-blind. Hotel, F&B, clinic, retail, auto-service, and wholesale persist kit `fiscalMetadata`. Logistics, construction, CRM, bank, and lab-connector have no KKM receipt path.

**Omnitech policy + queue (2026-12-23 PR #201; tenant isolation PR #287 `ca83cface`):** org `fiscalSettings` (`depositFiscalMode`, `mixedTenderReceiptMode`) on orchestrator Payments → Omnitech policy; Sync `fiscalSettings`. Durable `FiscalSaleQueue` on hotel, clinic, F&B, retail, auto-service, wholesale; Nest background queue drain uses **orch pool org list once per tick** + per-org tenant backlog (no cross-pool Prisma discover); `FISCAL_QUEUE_POOL_BY_APP` keys must match `satellite-pool/members`; history-before-retry; `IN_FLIGHT` with stale reclaim; completion hooks write fiscal ids back. Live KKM stays VENDOR/STUB — no Scaffold ✅ / `ga` / Pilot flip.

**Kit integration client tenant (PR15, 2026-12-31):** `@era/satellite-kit` clients resolve org **explicit → ALS only** (no Prisma process-bind); DEDICATED/ONPREM HTTP uses `applySatelliteSingleOrganizationTenantMiddleware`. **Kit integration client tenant (SHARED, 2026-12-30):** MDM grant backfill **pre-deploy** (`docker cp` into `/app`; managed secrets; kit-path `pg`; `--verify-complete` — [runbook](../runbooks/mdm-person-access-grant-backfill.md)); production calendar ALS-only orch path gated by `ERA_PRODUCTION_CALENDAR_VIA_ORCH` (default off); explicit org + DEDICATED bind unchanged. CI: `shared-integration-client-tenant.contract.test.ts`, `person-identity-access-grant.test.ts`, `calendar-production-gate.test.ts`, `test:mdm-grant-backfill-bundles`.

### Variant A access matrix (industry satellites)


---
