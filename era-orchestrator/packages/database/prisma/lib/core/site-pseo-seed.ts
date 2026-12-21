import fs from "node:fs";
import path from "node:path";
import type { Prisma, PrismaClient } from "../../../generated/client";
import type {
  SitePseoCluster,
  SitePseoLocale,
  SitePseoStatus,
} from "../../../generated/client";

export const SITE_PSEO_CLUSTERS = ["compare", "integrations", "use-cases"] as const;
export const SITE_PSEO_LOCALES = ["az", "ru", "en"] as const;
export const SITE_PSEO_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;

export type SitePseoClusterKey = (typeof SITE_PSEO_CLUSTERS)[number];
export type SitePseoLocaleKey = (typeof SITE_PSEO_LOCALES)[number];

export type SitePseoSeedPage = {
  cluster: SitePseoClusterKey;
  slug: string;
  locale: SitePseoLocaleKey;
  status: SitePseoStatus;
  sortOrder?: number;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  lead: string;
  canonicalPath: string;
  content: Record<string, unknown>;
};

export type SitePseoSeedFile = {
  seedVersion: string;
  pages: SitePseoSeedPage[];
};

export type SitePseoSeedResult = {
  created: number;
  updated: number;
  skippedLocked: number;
  skippedUnchanged: number;
};

const PLACEHOLDER_RE = /TODO|lorem ipsum|TBD|\{\{|PLACEHOLDER|FIXME/i;

function clusterToPrisma(cluster: SitePseoClusterKey): SitePseoCluster {
  return (cluster === "use-cases" ? "use_cases" : cluster) as SitePseoCluster;
}

function resolveSeedFile(): string {
  const candidates = [
    path.join(__dirname, "../../data/site-pseo-wave1.json"),
    path.join(__dirname, "../../prisma/data/site-pseo-wave1.json"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`site-pseo-wave1.json missing: ${candidates.join(" | ")}`);
}

export function loadSitePseoSeedFile(): SitePseoSeedFile {
  const raw = fs.readFileSync(resolveSeedFile(), "utf8");
  return JSON.parse(raw) as SitePseoSeedFile;
}

export function validateSitePseoSeedFile(file: SitePseoSeedFile): string[] {
  const errors: string[] = [];
  const keys = new Set<string>();
  const localesByEntity = new Map<string, Set<string>>();
  if (!file.seedVersion?.trim()) errors.push("seedVersion missing");
  if (!Array.isArray(file.pages) || file.pages.length < 240) {
    errors.push(`expected at least 240 pages, got ${file.pages?.length ?? 0}`);
  }
  for (const page of file.pages ?? []) {
    const key = `${page.cluster}|${page.slug}|${page.locale}`;
    if (keys.has(key)) errors.push(`duplicate ${key}`);
    keys.add(key);
    if (!SITE_PSEO_CLUSTERS.includes(page.cluster)) errors.push(`bad cluster ${key}`);
    if (!SITE_PSEO_LOCALES.includes(page.locale)) errors.push(`bad locale ${key}`);
    if (!page.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(page.slug)) {
      errors.push(`bad slug ${key}`);
    }
    const entity = `${page.cluster}|${page.slug}`;
    if (!localesByEntity.has(entity)) localesByEntity.set(entity, new Set());
    localesByEntity.get(entity)!.add(page.locale);
    const publicContent = { ...(page.content ?? {}) };
    delete publicContent.adr;
    const blob = JSON.stringify({ ...page, content: publicContent });
    if (PLACEHOLDER_RE.test(blob)) errors.push(`placeholder ${key}`);
    if (/nafta/i.test(blob)) errors.push(`client name ${key}`);
    if (/Thin doorway|There is no invented|docs\/adr|\bADR\b/i.test(blob)) {
      errors.push(`internal note ${key}`);
    }
    if (/@era\/fiscal/.test(blob)) errors.push(`internal package ${key}`);
    if (/globalPersonId/.test(blob)) errors.push(`internal field ${key}`);
    const related = (page.content as { related?: Array<{ slug?: string; title?: string }> })?.related;
    if (
      Array.isArray(related) &&
      related.some((rel) => !rel.title || rel.title === rel.slug)
    ) {
      errors.push(`related title ${key}`);
    }
    if ((page.lead ?? "").trim().length < 80) errors.push(`thin lead ${key}`);
    const sections = (page.content as { sections?: Array<{ body?: string }> })?.sections;
    if (!Array.isArray(sections) || sections.some((s) => String(s.body ?? "").trim().length < 120)) {
      errors.push(`thin section ${key}`);
    }
    if ((page.metaTitle ?? "").trim().length < 8) errors.push(`thin title ${key}`);
    if ((page.h1 ?? "").trim().length < 4) errors.push(`thin h1 ${key}`);
    const faq = (page.content as { faq?: unknown })?.faq;
    if (!Array.isArray(faq) || faq.length < 3) errors.push(`faq ${key}`);
  }
  for (const [entity, locs] of localesByEntity) {
    for (const loc of SITE_PSEO_LOCALES) {
      if (!locs.has(loc)) errors.push(`missing ${loc} for ${entity}`);
    }
  }
  return errors;
}

function seedPayload(page: SitePseoSeedPage, seedVersion: string) {
  const published = page.status === "PUBLISHED";
  return {
    status: page.status,
    metaTitle: page.metaTitle,
    metaDescription: page.metaDescription,
    h1: page.h1,
    lead: page.lead,
    canonicalPath: page.canonicalPath,
    content: page.content as Prisma.InputJsonValue,
    seedVersion,
    sortOrder: page.sortOrder ?? 0,
    publishedAt: published ? new Date() : null,
  };
}

/**
 * Idempotent first-wave sync.
 * Creates missing rows. Updates unlocked rows when seedVersion changed.
 * Leaves seedLocked rows alone unless force=true.
 */
export async function seedSitePseoPages(
  prisma: PrismaClient,
  opts?: { force?: boolean },
): Promise<SitePseoSeedResult> {
  const file = loadSitePseoSeedFile();
  const errors = validateSitePseoSeedFile(file);
  if (errors.length) {
    throw new Error(`site pSEO seed invalid: ${errors.slice(0, 8).join("; ")}`);
  }
  const result: SitePseoSeedResult = {
    created: 0,
    updated: 0,
    skippedLocked: 0,
    skippedUnchanged: 0,
  };
  const force = Boolean(opts?.force);

  for (const page of file.pages) {
    const cluster = clusterToPrisma(page.cluster);
    const locale = page.locale as SitePseoLocale;
    const existing = await prisma.sitePseoPage.findUnique({
      where: {
        cluster_slug_locale: {
          cluster,
          slug: page.slug,
          locale,
        },
      },
    });
    if (!existing) {
      await prisma.sitePseoPage.create({
        data: {
          cluster,
          slug: page.slug,
          locale,
          seedLocked: false,
          ...seedPayload(page, file.seedVersion),
        },
      });
      result.created += 1;
      continue;
    }
    if (existing.seedLocked && !force) {
      result.skippedLocked += 1;
      continue;
    }
    if (!force && existing.seedVersion === file.seedVersion) {
      result.skippedUnchanged += 1;
      continue;
    }
    const next = seedPayload(page, file.seedVersion);
    await prisma.sitePseoPage.update({
      where: { id: existing.id },
      data: {
        ...next,
        publishedAt:
          next.status === "PUBLISHED"
            ? existing.publishedAt ?? next.publishedAt
            : next.status === "DRAFT"
              ? existing.publishedAt
              : existing.publishedAt,
        seedLocked: force ? false : existing.seedLocked,
      },
    });
    result.updated += 1;
  }
  return result;
}
