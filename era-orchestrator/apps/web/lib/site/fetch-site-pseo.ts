import { unstable_cache } from "next/cache";
import type {
  PublicPseoPage,
  PublicPseoSlug,
  PublicPseoSummary,
  PseoCluster,
} from "./pseo-types";

function orchApiBase(): string {
  return (process.env.ORCH_API_INTERNAL_URL || "http://127.0.0.1:4000").replace(/\/$/, "");
}

async function fetchJson<T>(path: string): Promise<T | null> {
  const url =
    typeof window === "undefined"
      ? `${orchApiBase()}${path}`
      : `/api/public/pseo${path.replace("/v1/public/pseo", "")}`;
  try {
    const res = await fetch(url, { next: { revalidate: 120, tags: ["site-pseo"] } });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchPseoPage(
  cluster: PseoCluster,
  locale: string,
  slug: string,
): Promise<PublicPseoPage | null> {
  const run = unstable_cache(
    async () =>
      fetchJson<PublicPseoPage>(
        `/v1/public/pseo/${encodeURIComponent(cluster)}/${encodeURIComponent(slug)}?locale=${encodeURIComponent(locale)}`,
      ),
    ["site-pseo-page", cluster, locale, slug],
    { revalidate: 120, tags: ["site-pseo"] },
  );
  return run();
}

export async function fetchPseoList(
  cluster: PseoCluster,
  locale: string,
): Promise<PublicPseoSummary[]> {
  const run = unstable_cache(
    async () => {
      const body = await fetchJson<{ items?: PublicPseoSummary[] }>(
        `/v1/public/pseo/${encodeURIComponent(cluster)}?locale=${encodeURIComponent(locale)}`,
      );
      return body?.items ?? [];
    },
    ["site-pseo-list", cluster, locale],
    { revalidate: 120, tags: ["site-pseo"] },
  );
  return run();
}

export async function fetchPseoSlugs(): Promise<PublicPseoSlug[]> {
  const run = unstable_cache(
    async () => {
      const body = await fetchJson<{ items?: PublicPseoSlug[] }>("/v1/public/pseo/slugs");
      return body?.items ?? [];
    },
    ["site-pseo-slugs"],
    { revalidate: 120, tags: ["site-pseo"] },
  );
  return run();
}
