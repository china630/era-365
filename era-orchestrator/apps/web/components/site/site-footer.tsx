import type { ReactNode } from "react";
import Link from "next/link";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, PublicLegalFooter, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import type { SiteNavLabels } from "../../lib/i18n/site-nav-copy";
import { calcWizardHref } from "../../lib/site/calc-wizard-href";
import { siteLocalePath } from "../../lib/site/locale-path";
import type { SiteCatalogResponse } from "../../lib/site/site-catalog-types";
import { footerIndustriesSkirtColumns } from "../../lib/site/industry-catalog-helpers";
import { PilotBadge } from "./pilot-badge";

const FAQ_LABELS = {
  az: { navAria: "Hüquqi keçidlər", faq: "FAQ", terms: "Şərtlər", privacy: "Məxfilik", status: "Status" },
  ru: { navAria: "Юридические ссылки", faq: "FAQ", terms: "Условия", privacy: "Конфиденциальность", status: "Status" },
  en: { navAria: "Legal links", faq: "FAQ", terms: "Terms", privacy: "Privacy", status: "Status" },
} as const;

const INDUSTRIES_SKIRT_TITLE = {
  az: "Sənayelər",
  ru: "Отрасли",
  en: "Industries",
} as const;

type SiteContactExtras = {
  address?: string | null;
  legalName?: string | null;
  voen?: string | null;
};

type Props = {
  locale: Locale;
  catalog: SiteCatalogResponse;
  labels: SiteNavLabels;
  contactExtras?: SiteContactExtras;
};

export function SiteFooter({ locale, catalog, labels, contactExtras }: Props) {
  const legal = FAQ_LABELS[locale] ?? FAQ_LABELS.az;
  const year = new Date().getFullYear();
  const phoneDisplay = catalog.contact?.phoneDisplay ?? "+994 77 350 70 70";
  const phoneTel = catalog.contact?.phoneE164 ?? "+994773507070";
  const whatsapp = catalog.contact?.whatsappUrl ?? "https://wa.me/994773507070";
  const email = catalog.contact?.email ?? "chingiz@era-365.online";
  const address = contactExtras?.address ?? catalog.contact?.address;
  const legalName = contactExtras?.legalName ?? catalog.contact?.legalName;
  const voen = contactExtras?.voen ?? catalog.contact?.voen;
  const showLegalBlock = Boolean(address?.trim() || legalName?.trim() || voen?.trim());

  const coreSolutions = catalog.satellites.filter((s) => s.kind === "core" || s.kind === "platform");
  const industrySolutions = catalog.satellites.filter((s) => s.kind === "industry");
  const skirtColumns = footerIndustriesSkirtColumns(catalog);
  const contactTitle =
    locale === "ru" ? "Контакты / начать" : locale === "en" ? "Contact / get started" : "Əlaqə / başla";

  return (
    <footer className="border-t border-[#D5DADF]/80 bg-white/80">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <p className="mb-3 text-sm font-semibold text-[#34495E]">{labels.solutions}</p>
          <div className="grid gap-6 sm:grid-cols-2">
            <FooterColumn title={locale === "en" ? "Core & platform" : locale === "ru" ? "Ядро и платформа" : "Nüvə və platforma"}>
              <ul className="m-0 list-none space-y-1.5 p-0 text-sm">
                {coreSolutions.map((s) => (
                  <li key={s.publicSlug}>
                    <Link
                      href={siteLocalePath(locale, `/satellites/${s.publicSlug}`)}
                      className="text-[#34495E] no-underline hover:text-[#2980B9]"
                    >
                      {s.name}
                      {s.maturity === "pilot" || s.maturity === "in_development" ? (
                        <PilotBadge label={labels.pilot} />
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </FooterColumn>
            <FooterColumn title={locale === "en" ? "Industry products" : locale === "ru" ? "Отраслевые продукты" : "Sənaye məhsulları"}>
              <ul className="m-0 list-none space-y-1.5 p-0 text-sm">
                {industrySolutions.map((s) => (
                  <li key={s.publicSlug}>
                    <Link
                      href={siteLocalePath(locale, `/satellites/${s.publicSlug}`)}
                      className="text-[#34495E] no-underline hover:text-[#2980B9]"
                    >
                      {s.name}
                      {s.maturity === "pilot" ? <PilotBadge label={labels.pilot} /> : null}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    href={siteLocalePath(locale, "/satellites")}
                    className="font-medium text-[#2980B9] no-underline"
                  >
                    {labels.allSolutions}
                  </Link>
                </li>
              </ul>
            </FooterColumn>
          </div>
        </div>

        <FooterColumn title={labels.resources}>
          <ul className="m-0 list-none space-y-1.5 p-0 text-sm">
            <FooterLink locale={locale} href="/help" label={labels.faq} />
            <FooterLink locale={locale} href="/compare" label={labels.compare} />
            <FooterLink locale={locale} href="/integrations" label={labels.integrations} />
            <FooterLink locale={locale} href="/use-cases" label={labels.useCases} />
            <FooterLink locale={locale} href="/partners" label={labels.partner} />
            <FooterLink locale={locale} href="/contact" label={labels.contact} />
            <FooterLink locale={locale} href="/terms" label={labels.terms} />
            <FooterLink locale={locale} href="/pricing" label={labels.pricing} />
          </ul>
        </FooterColumn>

        <FooterColumn title={contactTitle}>
          <ul className="m-0 mb-3 list-none space-y-1.5 p-0 text-sm text-[#34495E]">
            <li>
              <a href={`tel:${phoneTel}`} className="no-underline hover:text-[#2980B9]">
                {phoneDisplay}
              </a>
            </li>
            <li>
              <a
                href={whatsapp}
                className="no-underline hover:text-[#2980B9]"
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp
              </a>
            </li>
            <li>
              <a href={`mailto:${email}`} className="no-underline hover:text-[#2980B9]">
                {email}
              </a>
            </li>
            {showLegalBlock ? (
              <>
                {legalName?.trim() ? <li>{legalName}</li> : null}
                {voen?.trim() ? <li>VÖEN {voen}</li> : null}
                {address?.trim() ? <li>{address}</li> : null}
              </>
            ) : null}
          </ul>
          <div className="flex flex-col gap-2">
            <Link
              href={siteLocalePath(locale, "/register-org")}
              className={`${PRIMARY_BUTTON_CLASS} text-center text-xs no-underline`}
            >
              {labels.ctaTrial}
            </Link>
            <Link
              href={siteLocalePath(locale, "/demo")}
              className="text-center text-sm font-medium text-[#34495E] no-underline hover:text-[#2980B9]"
            >
              {labels.ctaDemo}
            </Link>
            <Link
              href={calcWizardHref(locale, { mode: "pick" })}
              className={`${SECONDARY_BUTTON_CLASS} text-center text-xs text-[#2980B9] no-underline`}
            >
              {labels.calculator}
            </Link>
          </div>
        </FooterColumn>
      </div>

      <div className="border-t border-[#EBEDF0] bg-[#F7F9FA]/90">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <p className="m-0 text-sm font-semibold text-[#34495E]">
            {INDUSTRIES_SKIRT_TITLE[locale] ?? INDUSTRIES_SKIRT_TITLE.az}
          </p>
          <div className="mt-4 grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {skirtColumns.map((col, ci) => (
              <div key={`skirt-col-${ci}`} className="space-y-4">
                {col.map(({ group, industries }) => (
                  <div key={group.slug}>
                    <p className="mb-1.5 text-sm font-bold text-[#34495E]">{group.name}</p>
                    <ul className="m-0 list-none space-y-1 p-0 text-xs text-[#5A6A75]">
                      {industries.map((ind) => (
                        <li key={ind.slug}>
                          <Link
                            href={siteLocalePath(locale, `/industries/${ind.slug}`)}
                            className="text-[#34495E] no-underline hover:text-[#2980B9]"
                          >
                            {ind.name}
                            {ind.maturity === "pilot" ? <PilotBadge label={labels.pilot} /> : null}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <Link
            href={siteLocalePath(locale, "/industries")}
            className="mt-4 inline-block text-sm font-medium text-[#2980B9] no-underline"
          >
            {labels.allIndustries}
          </Link>
        </div>
      </div>

      <div className="border-t border-[#EBEDF0]">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 text-sm text-[#5A6A75] sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-center gap-2">
            <img src="/brand/logo.svg" alt="ERA 365" className="h-6 w-auto" width={99} height={24} />
            <span>© {year}</span>
          </span>
          <PublicLegalFooter
            locale={locale}
            faqHref={siteLocalePath(locale, "/help")}
            urls={{
              terms: siteLocalePath(locale, "/terms"),
              privacy: siteLocalePath(locale, "/privacy"),
              status: siteLocalePath(locale, "/status"),
            }}
            labels={{
              navAria: legal.navAria,
              faq: legal.faq,
              terms: legal.terms,
              privacy: legal.privacy,
              status: legal.status,
            }}
          />
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-3 text-sm font-semibold text-[#34495E]">{title}</p>
      {children}
    </div>
  );
}

function FooterLink({ locale, href, label }: { locale: Locale; href: string; label: string }) {
  return (
    <li>
      <Link
        href={siteLocalePath(locale, href)}
        className="text-[#34495E] no-underline hover:text-[#2980B9]"
      >
        {label}
      </Link>
    </li>
  );
}