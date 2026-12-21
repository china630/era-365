import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from "@nestjs/common";
import {
  seedSitePseoPages,
  type SitePseoCluster,
  type SitePseoLocale,
  type SitePseoStatus,
} from "@era365/database";
import { PrismaService } from "../prisma/prisma.service";

const CLUSTERS = ["compare", "integrations", "use-cases"] as const;
const LOCALES = ["az", "ru", "en"] as const;
const STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type PseoClusterParam = (typeof CLUSTERS)[number];

function asCluster(raw: string | undefined): SitePseoCluster {
  const v = (raw ?? "").trim();
  if (v === "use-cases") return "use_cases";
  if (v === "compare" || v === "integrations") return v;
  throw new BadRequestException("cluster");
}

function clusterToPublic(cluster: SitePseoCluster): PseoClusterParam {
  return cluster === "use_cases" ? "use-cases" : cluster;
}

function asLocale(raw: string | undefined): SitePseoLocale {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "az" || v === "ru" || v === "en") return v;
  throw new BadRequestException("locale");
}

function asStatus(raw: string | undefined): SitePseoStatus | undefined {
  if (raw == null || raw === "") return undefined;
  const v = raw.trim().toUpperCase();
  if (v === "DRAFT" || v === "PUBLISHED" || v === "ARCHIVED") return v;
  throw new BadRequestException("status");
}

function asSlug(raw: string | undefined): string {
  const v = (raw ?? "").trim().toLowerCase();
  if (!SLUG_RE.test(v)) throw new BadRequestException("slug");
  return v;
}

function publicPath(cluster: SitePseoCluster, slug: string): string {
  return `/${clusterToPublic(cluster)}/${slug}`;
}

function publicContent(content: unknown): unknown {
  if (!content || typeof content !== "object" || Array.isArray(content)) return content;
  const { adr: _adr, ...rest } = content as Record<string, unknown>;
  return rest;
}

@Injectable()
export class SitePseoService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SitePseoService.name);
  private seedRun: Promise<void> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap(): void {
    void this.syncFromRepo();
  }

  async syncFromRepo(force = false): Promise<{ ok: boolean; result?: unknown }> {
    if (!this.seedRun) {
      this.seedRun = this.runSeed(force).finally(() => {
        this.seedRun = null;
      });
    }
    try {
      await this.seedRun;
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  private async runSeed(force: boolean): Promise<void> {
    try {
      const result = await seedSitePseoPages(this.prisma, { force });
      this.logger.log(
        `site pSEO sync created=${result.created} updated=${result.updated} locked=${result.skippedLocked}`,
      );
    } catch (e) {
      this.logger.warn(
        `site pSEO sync skipped: ${e instanceof Error ? e.message : String(e)}`,
      );
      throw e;
    }
  }

  async getPublicPage(clusterRaw: string, localeRaw: string, slugRaw: string) {
    const cluster = asCluster(clusterRaw);
    const locale = asLocale(localeRaw);
    const slug = asSlug(slugRaw);
    const row = await this.prisma.sitePseoPage.findUnique({
      where: { cluster_slug_locale: { cluster, slug, locale } },
    });
    if (!row || row.status !== "PUBLISHED") {
      throw new NotFoundException("pseo page");
    }
    return this.toPublic(row);
  }

  async listPublic(clusterRaw: string, localeRaw: string) {
    const cluster = asCluster(clusterRaw);
    const locale = asLocale(localeRaw);
    const rows = await this.prisma.sitePseoPage.findMany({
      where: { cluster, locale, status: "PUBLISHED" },
      orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
    });
    return {
      cluster: clusterToPublic(cluster),
      locale,
      items: rows.map((row) => this.toPublicSummary(row)),
    };
  }

  async listPublicSlugs() {
    const rows = await this.prisma.sitePseoPage.findMany({
      where: { status: "PUBLISHED" },
      select: {
        cluster: true,
        slug: true,
        locale: true,
        h1: true,
        lead: true,
        canonicalPath: true,
        updatedAt: true,
      },
      orderBy: [{ cluster: "asc" }, { slug: "asc" }, { locale: "asc" }],
    });
    return {
      items: rows.map((row) => ({
        cluster: clusterToPublic(row.cluster),
        slug: row.slug,
        locale: row.locale,
        h1: row.h1,
        lead: row.lead,
        path: row.canonicalPath || publicPath(row.cluster, row.slug),
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  }

  async listAdmin(query: {
    cluster?: string;
    locale?: string;
    status?: string;
    q?: string;
  }) {
    const where: Record<string, unknown> = {};
    if (query.cluster) where.cluster = asCluster(query.cluster);
    if (query.locale) where.locale = asLocale(query.locale);
    const status = asStatus(query.status);
    if (status) where.status = status;
    const q = (query.q ?? "").trim();
    if (q) {
      where.OR = [
        { slug: { contains: q, mode: "insensitive" } },
        { h1: { contains: q, mode: "insensitive" } },
        { metaTitle: { contains: q, mode: "insensitive" } },
      ];
    }
    const rows = await this.prisma.sitePseoPage.findMany({
      where,
      orderBy: [{ cluster: "asc" }, { sortOrder: "asc" }, { slug: "asc" }, { locale: "asc" }],
    });
    return { items: rows.map((row) => this.toAdmin(row)) };
  }

  async getAdmin(id: string) {
    const row = await this.prisma.sitePseoPage.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("pseo page");
    return this.toAdmin(row);
  }

  async createAdmin(body: Record<string, unknown>) {
    const cluster = asCluster(String(body.cluster ?? ""));
    const locale = asLocale(String(body.locale ?? ""));
    const slug = asSlug(String(body.slug ?? ""));
    const status = asStatus(String(body.status ?? "DRAFT")) ?? "DRAFT";
    const metaTitle = String(body.metaTitle ?? "").trim();
    const metaDescription = String(body.metaDescription ?? "").trim();
    const h1 = String(body.h1 ?? "").trim();
    const lead = String(body.lead ?? "").trim();
    if (!metaTitle || !metaDescription || !h1 || !lead) {
      throw new BadRequestException("metaTitle, metaDescription, h1, lead");
    }
    const content =
      body.content && typeof body.content === "object" ? body.content : {};
    const row = await this.prisma.sitePseoPage.create({
      data: {
        cluster,
        slug,
        locale,
        status,
        metaTitle,
        metaDescription,
        h1,
        lead,
        canonicalPath:
          String(body.canonicalPath ?? "").trim() || publicPath(cluster, slug),
        content: content as never,
        seedLocked: true,
        sortOrder: Number(body.sortOrder ?? 0) || 0,
        publishedAt: status === "PUBLISHED" ? new Date() : null,
      },
    });
    return this.toAdmin(row);
  }

  async patchAdmin(id: string, body: Record<string, unknown>) {
    const existing = await this.prisma.sitePseoPage.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("pseo page");
    const data: Record<string, unknown> = { seedLocked: true };
    if (body.metaTitle != null) data.metaTitle = String(body.metaTitle).trim();
    if (body.metaDescription != null) {
      data.metaDescription = String(body.metaDescription).trim();
    }
    if (body.h1 != null) data.h1 = String(body.h1).trim();
    if (body.lead != null) data.lead = String(body.lead).trim();
    if (body.canonicalPath != null) {
      data.canonicalPath = String(body.canonicalPath).trim();
    }
    if (body.content != null) {
      if (typeof body.content !== "object") throw new BadRequestException("content");
      data.content = body.content;
    }
    if (body.sortOrder != null) data.sortOrder = Number(body.sortOrder) || 0;
    if (body.status != null) {
      const status = asStatus(String(body.status));
      if (!status) throw new BadRequestException("status");
      data.status = status;
      if (status === "PUBLISHED" && existing.status !== "PUBLISHED") {
        data.publishedAt = new Date();
      }
    }
    const row = await this.prisma.sitePseoPage.update({
      where: { id },
      data: data as never,
    });
    void this.revalidatePublicCache();
    return this.toAdmin(row);
  }

  private async revalidatePublicCache(): Promise<void> {
    const base = process.env.ORCH_WEB_INTERNAL_URL?.trim();
    const secret = process.env.PSEO_REVALIDATE_SECRET?.trim();
    if (!base || !secret) return;
    try {
      await fetch(`${base.replace(/\/$/, "")}/api/revalidate-pseo`, {
        method: "POST",
        headers: { "x-pseo-revalidate": secret },
      });
    } catch (e) {
      this.logger.warn(
        `pseo revalidate skipped: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  async setStatus(id: string, status: SitePseoStatus) {
    return this.patchAdmin(id, { status });
  }

  private toPublic(row: {
    cluster: SitePseoCluster;
    slug: string;
    locale: SitePseoLocale;
    metaTitle: string;
    metaDescription: string;
    h1: string;
    lead: string;
    canonicalPath: string;
    content: unknown;
    updatedAt: Date;
    publishedAt: Date | null;
  }) {
    return {
      cluster: clusterToPublic(row.cluster),
      slug: row.slug,
      locale: row.locale,
      metaTitle: row.metaTitle,
      metaDescription: row.metaDescription,
      h1: row.h1,
      lead: row.lead,
      canonicalPath: row.canonicalPath || publicPath(row.cluster, row.slug),
      content: publicContent(row.content),
      updatedAt: row.updatedAt.toISOString(),
      publishedAt: row.publishedAt?.toISOString() ?? null,
    };
  }

  private toPublicSummary(row: {
    cluster: SitePseoCluster;
    slug: string;
    locale: SitePseoLocale;
    h1: string;
    lead: string;
    metaDescription: string;
    canonicalPath: string;
    sortOrder: number;
  }) {
    return {
      cluster: clusterToPublic(row.cluster),
      slug: row.slug,
      locale: row.locale,
      h1: row.h1,
      lead: row.lead,
      metaDescription: row.metaDescription,
      canonicalPath: row.canonicalPath || publicPath(row.cluster, row.slug),
      sortOrder: row.sortOrder,
    };
  }

  private toAdmin(row: {
    id: string;
    cluster: SitePseoCluster;
    slug: string;
    locale: SitePseoLocale;
    status: SitePseoStatus;
    metaTitle: string;
    metaDescription: string;
    h1: string;
    lead: string;
    canonicalPath: string;
    content: unknown;
    seedVersion: string | null;
    seedLocked: boolean;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
    publishedAt: Date | null;
  }) {
    return {
      ...this.toPublic(row),
      id: row.id,
      status: row.status,
      seedVersion: row.seedVersion,
      seedLocked: row.seedLocked,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
