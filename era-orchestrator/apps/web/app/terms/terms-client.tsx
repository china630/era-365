import { LegalMarkdown } from "../../components/site/legal-markdown";

type Props = {
  markdown: string;
};

/** Legacy route helper: renders approved terms markdown (locale switch lives in SiteHeader). */
export function TermsPageClient({ markdown }: Props) {
  return (
    <div className="mx-auto max-w-2xl">
      <LegalMarkdown markdown={markdown} />
    </div>
  );
}