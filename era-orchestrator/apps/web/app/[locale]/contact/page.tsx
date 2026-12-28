import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale, type Locale } from "@era/i18n-common";
import { DemoRequestForm } from "../../../components/site/demo-request-form";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { getSiteNavCopy } from "../../../lib/i18n/site-nav-copy";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { fetchSiteContacts } from "../../../lib/site/fetch-site-contacts";
import { buildStaticPageMetadata } from "../../../lib/site/build-static-page-metadata";

export const revalidate = 120;

const LEGAL_EMAIL = "legal@era-365.online";

export function generateStaticParams() {
  return [{ locale: "az" }, { locale: "ru" }, { locale: "en" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
  if (!isLocale(raw)) return {};
  const locale = raw as Locale;
  const t = await getTranslations({ locale, namespace: "site.contact" });
  return buildStaticPageMetadata(locale, "contact", "/contact", {
    title: t("title"),
    description: t("intro"),
  });
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const [catalog, labels, contacts] = await Promise.all([
    fetchSiteCatalog(locale),
    Promise.resolve(getSiteNavCopy(locale)),
    fetchSiteContacts(),
  ]);

  const phone = contacts.phone || "+994 77 350 70 70";
  const e164 = contacts.phoneE164 || "+994773507070";
  const email = contacts.email || "chingiz@era-365.online";
  const wa = e164.replace(/\D/g, "");
  const legalName = contacts.legalName || '"ERA-365" MMC';
  const voen = contacts.voen || "1606170931";
  const address =
    contacts.address ||
    "AZ1002, Bakı şəhəri, Nizami rayonu, Tofiq Abbasov, ev 42, mənzil 2";

  const detailsTitle =
    locale === "ru" ? "Связаться с нами" : locale === "en" ? "Contact us" : "Bizimlə əlaqə";
  const formTitle = labels.requestDemo;
  const legalLabel =
    locale === "ru" ? "Юридические уведомления" : locale === "en" ? "Legal notices" : "Hüquqi bildirişlər";

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <h1 className="m-0 text-2xl font-bold text-[#34495E]">{labels.contact}</h1>
      <div className="mt-8 grid gap-6 lg:grid-cols-2 lg:items-stretch">
        <div className="rounded-2xl border border-[#D5DADF] bg-white p-6 shadow-sm">
          <h2 className="m-0 text-lg font-semibold text-[#34495E]">{detailsTitle}</h2>
          <ul className="mt-4 space-y-2 text-sm text-[#34495E]">
            <li>
              <a className="font-medium text-[#2980B9] no-underline hover:text-[#2471A3]" href={`tel:${e164}`}>
                {phone}
              </a>
            </li>
            <li>
              <a
                className="font-medium text-[#2980B9] no-underline hover:text-[#2471A3]"
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp
              </a>
            </li>
            <li>
              <a className="font-medium text-[#2980B9] no-underline hover:text-[#2471A3]" href={`mailto:${email}`}>
                {email}
              </a>
            </li>
            <li>
              <span className="text-[#5A6A75]">{legalLabel}: </span>
              <a
                className="font-medium text-[#2980B9] no-underline hover:text-[#2471A3]"
                href={`mailto:${LEGAL_EMAIL}`}
              >
                {LEGAL_EMAIL}
              </a>
            </li>
          </ul>
          <div className="mt-6 border-t border-[#EBEDF0] pt-4 text-sm text-[#5A6A75]">
            <p className="m-0 font-medium text-[#34495E]">{legalName}</p>
            <p className="mt-1 mb-0">
              {locale === "en" ? "Tax ID (VÖEN)" : "VÖEN"}: {voen}
            </p>
            <p className="mt-1 mb-0">{address}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-[#D5DADF] bg-white p-6 shadow-sm">
          <h2 className="m-0 text-lg font-semibold text-[#34495E]">{formTitle}</h2>
          <div className="mt-4">
            <DemoRequestForm locale={locale} catalog={catalog} source="contact_page" />
          </div>
        </div>
      </div>
    </SitePublicShell>
  );
}