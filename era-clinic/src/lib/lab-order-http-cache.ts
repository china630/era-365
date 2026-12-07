type HeaderBag = {
  headers: Record<string, string | string[] | undefined>;
};

type HeaderWriter = {
  setHeader(name: string, value: string): void;
};

/**
 * Lab-order detail and result reads must not answer 304.
 * Express generates an ETag and `fresh` treats a matching If-None-Match as
 * unchanged, so a save that did not alter the body (or a cached copy) hid
 * the new values from the next GET.
 */
export function bypassLabOrderHttpCache(req: HeaderBag, res: HeaderWriter): void {
  delete req.headers["if-none-match"];
  delete req.headers["if-modified-since"];
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "ETag",
    `W/"lab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}"`,
  );
}
