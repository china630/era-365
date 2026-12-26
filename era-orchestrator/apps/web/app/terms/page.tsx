import { getLocale } from "next-intl/server";
import { TermsPageClient } from "./terms-client";
import type { Locale } from "@era/i18n-common";
import { loadTermsMarkdown } from "../../lib/legal/load-terms-markdown";

export default async function TermsPage() {
  const locale = (await getLocale()) as Locale;
  const markdown = loadTermsMarkdown(locale);
  return <TermsPageClient markdown={markdown} />;
}
