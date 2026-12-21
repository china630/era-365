# ADR: Public site programmatic SEO engine

**Status:** Accepted  
**Date:** 2026-12-21  
**Apps:** `era-orchestrator`

## Context

The marketing site already serves products and industries from Postgres (`docs/adr/public-site-catalog-read-path.md`). Stage 2 adds high-signal comparison, integration, and use-case pages without generating thin city doorway URLs.

## Decision

1. **Table `site_pseo_pages`.** One row per `(cluster, slug, locale)` with `cluster` in `compare | integrations | use-cases`, `locale` in `az | ru | en`, and `status` in `DRAFT | PUBLISHED | ARCHIVED`. SEO fields and a structured `content` JSON (sections, matrix/flow/workflow, FAQ, CTA, related links) live on the row.
2. **Public reads are DB-only.** `GET /v1/public/pseo/:cluster?locale=`, `GET /v1/public/pseo/:cluster/:slug?locale=`, and `GET /v1/public/pseo/slugs` return `PUBLISHED` rows. `DRAFT` and `ARCHIVED` are HTTP 404 on the detail read and omitted from lists, sitemap, and llms.
3. **Seed is off the public path.** `seedSitePseoPages` runs at API bootstrap and `POST /v1/admin/pseo/sync`. It creates missing rows. It updates unlocked rows when `seedVersion` changes. Super Admin edits set `seedLocked`. `force=true` overwrites locked rows.
4. **Super Admin.** ` /v1/admin/pseo` requires JWT + SuperAdmin + `ADMIN_PLATFORM`. The vendor console screen is `platform-web` `/pseo` (legacy `/super-admin/pseo` redirects there).
5. **ISR.** Marketing routes use `revalidate = 120` and cache tag `site-pseo`. After an admin write the API POSTs `/api/revalidate-pseo` when `ORCH_WEB_INTERNAL_URL` and `PSEO_REVALIDATE_SECRET` are set.
6. **Facts.** Compare pages state competitor price only when it is public; otherwise the localized “not publicly disclosed / on request” string. First wave is 92 entities × 3 locales (276 pages). Public copy stays customer-facing. No small-city geo multiplication.

## Consequences

- Public HTML for a published slug can be served from the Next cache with near-zero Postgres load.
- Editors can unpublish without a redeploy; the next revalidate or 120s window drops the URL from sitemap/llms.
- Stage 1 catalog tables are unchanged.

## Out of scope

- Marking AC-CP-SITE Scaffold ✅ or SHIPPED.
- Auto-generating pages per settlement.
