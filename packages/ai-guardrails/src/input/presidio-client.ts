import type { PresidioClient, PresidioEntity } from "../types";

export type HttpPresidioOptions = {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

/** HTTP adapter for an internal Presidio analyzer (no public port in prod). */
export function createHttpPresidioClient(options: HttpPresidioOptions): PresidioClient {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 300;

  return {
    async analyze(text: string, language: string): Promise<PresidioEntity[]> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchFn(`${options.baseUrl.replace(/\/$/, "")}/analyze`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text, language }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`presidio_http_${res.status}`);
        const data = (await res.json()) as { entities?: PresidioEntity[] };
        return data.entities ?? [];
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export function maskPresidioEntities(
  text: string,
  entities: PresidioEntity[],
  mask: (kind: string, slice: string) => string,
): string {
  const sorted = [...entities].sort((a, b) => b.start - a.start);
  let out = text;
  for (const ent of sorted) {
    const slice = text.slice(ent.start, ent.end);
    const placeholder = mask(ent.entity_type, slice);
    out = out.slice(0, ent.start) + placeholder + out.slice(ent.end);
  }
  return out;
}