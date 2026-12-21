# ADR: Public site catalog is a database read

**Status:** Accepted  
**Date:** 2026-12-14  
**Apps:** `era-orchestrator`

## Context

`GET /v1/public/site-catalog` and `GET /v1/public/site-catalog/page-meta` were calling `seedSiteContentV4` on every request. Nest loads `@era365/database` through `packages/database/index.cjs` (`main`), not `index.ts`. That CommonJS entry did not re-export the site seed functions, so each public read threw `seedSiteContentV4 is not a function`. The catalog handler turned the throw into an empty `{ satellites: [], industries: [], unavailable: true }`. Page meta returned HTTP 500. The rows already in Postgres were never read.

The image build also rewrote `index.cjs` with a shorter stub, so fixing only the repo file would not survive `docker build`.

## Decision

1. **Public reads only query the database.** `getPublicCatalog`, `getPublicSatellite`, `getPublicIndustry`, and `getPublicPageMeta` do not seed and do not sync `site-content-v4.json`. A seed failure must not replace a populated catalog with an empty one.
2. **`seedSiteContentV4` is off the request path.** The API runs it once from `OnApplicationBootstrap` (not awaited, so listen is not blocked). Errors are a warning. The same function is `POST /v1/admin/site-catalog/sync-content` (super-admin). After a successful sync the service increments `site.catalog_cache_version`.
3. **`seedSiteCatalog` does not call `seedSiteContentV4`.** Empty-table structure bootstrap (profiles, industries, edges, presets, `site.*` defaults) may still run from admin screens and from pricing catalog align. It does not run on a public catalog read.
4. **Page meta degrades like the catalog.** A missing row stays 404. A bad query stays 400. Any other failure is HTTP 200 `{ unavailable: true }` with empty title and description. The site treats `unavailable` as “use the static fallback”.
5. **`index.cjs` re-exports every runtime value `index.ts` exports**, including the site seeds and `seedLandingModuleMarketing`. The image build must not replace that file. `npm run build` in `@era365/database` fails if those exports are missing.

## Overwrite semantics of `seedSiteContentV4`

The sync reads `prisma/data/site-content-v4.json` (from either the TypeScript tree or `runtime-cjs`). ADR-backed marketing copy lives in `prisma/data/site-content-v4-adr-copy.json` and is applied onto that JSON by `scripts/apply-site-content-v4-adr-copy.mjs`.

- **Creates** a missing industry group, a missing industry, a missing `site_page_meta` row (when the JSON title is non-empty), a missing industry from `catalogOps.ensureIndustries`, and any missing `site_industry_items` row from `SITE_INDUSTRY_CATALOG_SEEDS` (all 20 published industries, including laboratories, leasing, nbco-mfi, manufacturing and business-services).
- **Does not create** a satellite public profile, a module public profile, or an industry preset. Those rows must already exist.
- **Approved rows** stay fill-if-empty. Locale JSON (`names`, `descriptions`, `tagline`, `summary`, `audience`, `body`, `servedNow`, `priceUnit`, `priceNote`, feature lists) is written only when that locale is empty. A non-empty admin string on an `approved` row is not replaced.
- **Draft rows** (`contentStatus` is not `approved`) take the repo JSON for those locale maps, pains, solutions, FAQ, SEO and content sources. That is how Stage 1 copy reaches a database that already has older draft text. A second run with the same JSON writes the same values.
- **Other JSON blobs** (`faq`, `seo`, `pains`, `solutions`, `slugAliases`, `contentSources`, `alsoGroupSlugs`) are written only when the stored value is empty.
- **`contentStatus`** moves from `draft` to the JSON status. `approved` is never downgraded. Any other stored status is left as-is.
- **`priceModel`** on a module profile: empty or the schema default `fixed` may be replaced by an inferred model (`gate`, `capacity`, `per_person`, …) or by the JSON value. Any other stored model is kept. `fixed` cannot be told apart from the column default, so an admin who saved `fixed` on purpose is overwritten on the next sync.
- **`sortOrder`** is filled only when the stored value is `0` and the JSON value is greater than `0`.
- **`groupSlug` / `maturityOverride`** are filled only when the stored value is null.
- **Forced hide:** `catalogOps.hideIndustrySlugs` sets `visibility` to `HIDDEN` on every sync, including when an admin had set `VISIBLE`. `leasing-nbco` is always hidden. `catalogOps.ensureIndustries[].visibility` is written on every sync when the JSON sets it.
- **Industry groups:** names and descriptions are replaced only when the whole locale map is empty. A group that already has one locale is not partial-filled.

A second run that finds nothing empty does not change those fields. The cache version still increments after a successful sync so the public payload’s `cacheVersion` moves.

## Consequences

- Solutions and Industries render from existing rows even when the JSON file is missing or the sync throws.
- The first successful sync after this change fills `site_page_meta` and `site_industry_groups` (they stayed at 0 while the read-path sync threw).
- Startup sync also inserts missing industry–product links, so a published industry page is not left with `items: []`.
- Replicas each run the sync at boot. The sync is idempotent; the cache counter can move once per process.
- `sitemap.xml` lists every visible industry, including `in_development`. `/llms.txt`, `/llms-full.txt` and `/{locale}/llms.txt` list all 13 solutions and 20 industries.

## Out of scope

- Marking AC-CP-SITE Scaffold ✅ or SHIPPED. UAT on the public site is still open.
- Editing admin copy from this ADR.
