export type TrackParams = Record<string, string | number | boolean | undefined>;

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

/** Vendor-neutral analytics hook — GA4 gtag / GTM dataLayer when present, else dev console. Server: no-op. */
export function track(event: string, params?: TrackParams): void {
  if (typeof window === "undefined") return;
  const payload = { event, ...(params ?? {}) };
  const w = window as AnalyticsWindow;
  if (typeof w.gtag === "function") {
    w.gtag("event", event, params ?? {});
    return;
  }
  const dl = w.dataLayer;
  if (Array.isArray(dl)) {
    dl.push(payload);
    return;
  }
  if (process.env.NODE_ENV !== "production") {
    console.debug("[track]", payload);
  }
}