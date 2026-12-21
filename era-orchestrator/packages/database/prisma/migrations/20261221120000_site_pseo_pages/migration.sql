-- Programmatic SEO pages for the public marketing site.
-- Create-only: new enums + table. No DROP / RENAME.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SitePseoCluster') THEN
    CREATE TYPE "SitePseoCluster" AS ENUM ('compare', 'integrations', 'use-cases');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SitePseoStatus') THEN
    CREATE TYPE "SitePseoStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SitePseoLocale') THEN
    CREATE TYPE "SitePseoLocale" AS ENUM ('az', 'ru', 'en');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "site_pseo_pages" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "cluster" "SitePseoCluster" NOT NULL,
  "slug" TEXT NOT NULL,
  "locale" "SitePseoLocale" NOT NULL,
  "status" "SitePseoStatus" NOT NULL DEFAULT 'DRAFT',
  "meta_title" TEXT NOT NULL,
  "meta_description" TEXT NOT NULL,
  "h1" TEXT NOT NULL,
  "lead" TEXT NOT NULL,
  "canonical_path" TEXT NOT NULL,
  "content" JSONB NOT NULL DEFAULT '{}',
  "seed_version" TEXT,
  "seed_locked" BOOLEAN NOT NULL DEFAULT false,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMP(3),
  CONSTRAINT "site_pseo_pages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "site_pseo_pages_cluster_slug_locale_key"
  ON "site_pseo_pages"("cluster", "slug", "locale");

CREATE INDEX IF NOT EXISTS "site_pseo_pages_status_cluster_locale_sort_order_idx"
  ON "site_pseo_pages"("status", "cluster", "locale", "sort_order");

CREATE INDEX IF NOT EXISTS "site_pseo_pages_status_locale_idx"
  ON "site_pseo_pages"("status", "locale");
