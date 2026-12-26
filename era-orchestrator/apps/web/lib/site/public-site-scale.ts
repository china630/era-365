/** Desktop-only marketing typography helper for era-365.online (not app.era-365.online). */

/** Applied on `<html>` while a public marketing shell is mounted (see `PublicMarketingHtmlScale`). */
export const PUBLIC_SITE_HTML_ATTR = "data-era-public-marketing";
export const PUBLIC_SITE_HTML_VALUE = "true";

/**
 * One compact layer on marketing shells when the document root stays at 16px
 * (`html[data-era-public-marketing="true"]`). Avoids stacking with global
 * `html { font-size: 13px }` on ops routes. Use `lg:` so compact root applies
 * only from the same breakpoint as era-desktop-root-scale.css.
 */
export const PUBLIC_SITE_SCALE_ROOT_CLASS =
  "max-lg:text-[100%] lg:text-[82.5%] lg:[&_*]:[text-size-adjust:100%]";