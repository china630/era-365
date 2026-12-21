import type { Metadata } from "next";
import {
  PseoIndexRoute,
  pseoIndexMetadata,
} from "../../../lib/site/pseo-route";

export const revalidate = 120;

export function generateStaticParams() {
  return [{ locale: "az" }, { locale: "ru" }, { locale: "en" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return pseoIndexMetadata(locale, "integrations");
}

export default async function IntegrationsIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return PseoIndexRoute({ localeRaw: locale, cluster: "integrations" });
}
