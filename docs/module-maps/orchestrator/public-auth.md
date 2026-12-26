## Public / auth

| Route | File | Notes |
|-------|------|-------|
| `/login` | `app/login/page.tsx` | AuthLoginCard; post-login 0/1/N routing (0 → onboarding gate, 1 → `/workspace`, N → `/organizations` picker on every login). Expired JWT → `/login?reason=expired` (session-guard in `lib/orch-api.ts` + `auth-context.tsx`) |
| `/kafe` | `app/kafe/page.tsx` | ERA Kafe chromeless signup. `POST /v1/public/kafe/onboard` bills Gate always; Zal/KDS/QR default off. Provisions F&B owner password + KAFE outlet, then SSO (fallback `/login?org=`). Lab firm: VÖEN `0123456789`, ERA ID `100000`, `owner@demo.com` / the management password set via `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD` |
| `/register` | `app/register/page.tsx` | User signup → `/organizations` |
| `/register-org` | `app/register-org/page.tsx` | Fallback org registration (modal preferred) |
| `/pricing` | `app/pricing/**` | Public catalog (TOC, meters, SKU constructor); prefer `/{locale}/pricing` |
| `/calc` | `app/calc/**` | Public subscription calculator (unprefixed; owns `?q=`). Linked from SiteHeader, industries, pricing |
| `/{az\|ru\|en}` | `app/[locale]/**` | Marketing IA: home, satellites, industries, pricing, demo, contact, calculator hub; SiteHeader/Footer from DB `site-catalog` (public reads do not seed; ADR `docs/adr/public-site-catalog-read-path.md`). Industry pages resolve quote lines through `quoteLineLabel` (no raw `foundation` / `cap:*`). Localized 404 reads `x-era-locale` and renders inside `SitePublicShell` (unknown `/{locale}/…` paths stay off the cabinet sidebar). `sitemap.xml` lists all 20 visible industries and 13 solutions. `/llms.txt`, `/llms-full.txt` and `/{locale}/llms.txt` do the same. Home “Who works with us” lists live clients from `lib/i18n/landing-home-v3-copy.ts` (az/ru/en); first production client is Nafta Sanatorium Hotel (`https://nafta.az`). |
| `/{locale}/compare`, `/integrations`, `/use-cases` (+ `/[slug]`) | `app/[locale]/compare/**`, `integrations/**`, `use-cases/**` | Programmatic SEO from `site_pseo_pages`. Public GET is DB-only; DRAFT/ARCHIVED → 404. ISR `revalidate=120`. ADR `docs/adr/public-site-pseo-engine.md`. Sitemap + `/llms.txt` list published slugs only. |
| `/satellites`, `/satellites/[slug]` | `app/satellites/**` | Legacy unprefixed → middleware 308 to `/{locale}/satellites…` |
| `/demo`, `/contact`, `/api/demo-request` | `app/[locale]/demo`, `contact`, `app/api/demo-request` | Demo → CRM `form_generic`; contacts from `system_config` site.* |
| `/help`, `/terms`, `/partner` | `app/help`, `app/terms`, `app/partner` | Public |
| GA4 (marketing only) | `app/layout.tsx`, `lib/analytics/ga-measurement-id.ts` | `gtag.js` via `next/script` on `era-365.online` / `www`. Default ID `G-7XNQ9WCV8F` in production. Override or disable with `NEXT_PUBLIC_GA_MEASUREMENT_ID` (empty string skips). Cabinet host `app.era-365.online` does not load GA. No CSP header in this app today. |
| Public marketing UX (PR1) | `era-orchestrator/apps/web` locale routes | Wizard calculator, product hero aside, pricing summary table, FAQ tabs, compare/use-case hubs, partners clients band, footer industry skirt, desktop `82.5%` scale on `LandingPageShell` only. Terms: `content/legal/terms-*.md` + `LegalMarkdown`. VAT copy: ƏDV xaric / без НДС / excl. VAT on pricing surfaces. |
| `/portal/person-access` | `app/portal/person-access/page.tsx` | MDM Phase 2 citizen consent (guest QR session) |
| `/agency/login` | `app/agency/login/page.tsx` | Hotel agency portal login → pick property → HMAC SSO |
| `/buyer/login` | `app/buyer/login/page.tsx` | Trade-credit buyer portal login → pick seller org → HMAC SSO to Finance `/buyer` (`trade_credit_control`) |
