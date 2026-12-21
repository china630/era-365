import type { Metadata } from "next";
import {
  PseoDetailRoute,
  pseoDetailMetadata,
} from "../../../../lib/site/pseo-route";

export const revalidate = 120;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  return pseoDetailMetadata(locale, "use-cases", slug);
}

export default async function UseCasesDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  return PseoDetailRoute({ localeRaw: locale, cluster: "use-cases", slug });
}
