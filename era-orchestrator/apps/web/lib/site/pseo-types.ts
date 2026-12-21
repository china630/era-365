export const PSEO_CLUSTERS = ["compare", "integrations", "use-cases"] as const;
export type PseoCluster = (typeof PSEO_CLUSTERS)[number];

export type PseoFaqItem = { q: string; a: string };

export type PseoRelated = {
  cluster: PseoCluster;
  slug: string;
  path: string;
  title?: string;
};

export type PseoContent = {
  kicker?: string;
  competitorName?: string;
  competitorPricing?: string;
  sections?: Array<{ heading: string; body: string }>;
  matrixTitle?: string;
  matrix?: Array<{ capability: string; competitor: string; era: string }>;
  flow?: string;
  spec?: string;
  workflow?: string;
  adr?: string;
  modules?: string[];
  industries?: string[];
  faq?: PseoFaqItem[];
  cta?: {
    demoPath?: string;
    calculatorPath?: string;
    demoLabel?: string;
    calcLabel?: string;
  };
  related?: PseoRelated[];
};

export type PublicPseoPage = {
  cluster: PseoCluster;
  slug: string;
  locale: string;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  lead: string;
  canonicalPath: string;
  content: PseoContent;
  updatedAt: string;
  publishedAt: string | null;
};

export type PublicPseoSummary = {
  cluster: PseoCluster;
  slug: string;
  locale: string;
  h1: string;
  lead: string;
  metaDescription: string;
  canonicalPath: string;
  sortOrder: number;
};

export type PublicPseoSlug = {
  cluster: PseoCluster;
  slug: string;
  locale: string;
  h1: string;
  lead: string;
  path: string;
  updatedAt: string;
};

export function isPseoCluster(value: string): value is PseoCluster {
  return (PSEO_CLUSTERS as readonly string[]).includes(value);
}
