"use client";

import { useLayoutEffect } from "react";
import {
  PUBLIC_SITE_HTML_ATTR,
  PUBLIC_SITE_HTML_VALUE,
} from "../../lib/site/public-site-scale";

/** Keeps marketing at a 16px root so `PUBLIC_SITE_SCALE_ROOT_CLASS` is the only desktop compact layer. */
export function PublicMarketingHtmlScale() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute(PUBLIC_SITE_HTML_ATTR, PUBLIC_SITE_HTML_VALUE);
    return () => root.removeAttribute(PUBLIC_SITE_HTML_ATTR);
  }, []);
  return null;
}