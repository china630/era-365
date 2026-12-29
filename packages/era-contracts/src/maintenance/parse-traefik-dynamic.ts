import { parse as parseYaml } from "yaml";

export type TraefikRouterBase = {
  rule: string;
  service: string;
};

type TraefikDynamicDoc = {
  http?: {
    routers?: Record<
      string,
      {
        rule?: string;
        service?: string;
      }
    >;
  };
};

/** Parse router rule + backend service from Traefik file provider YAML (dynamic.yml). */
export function parseTraefikDynamicRouters(
  yamlText: string,
): Record<string, TraefikRouterBase> {
  const doc = parseYaml(yamlText) as TraefikDynamicDoc;
  const routers = doc?.http?.routers ?? {};
  const out: Record<string, TraefikRouterBase> = {};
  for (const [name, cfg] of Object.entries(routers)) {
    if (!cfg?.rule || !cfg?.service) continue;
    const rule =
      typeof cfg.rule === "string" ? cfg.rule.trim() : String(cfg.rule).trim();
    out[name] = { rule, service: String(cfg.service).trim() };
  }
  return out;
}