import type { ReactNode } from "react";
import { PublicMarketingHtmlScale } from "../site/public-marketing-html-scale";
import { PUBLIC_SITE_SCALE_ROOT_CLASS } from "../../lib/site/public-site-scale";

export function LandingPageShell({ children }: { children: ReactNode }) {
  return (
    <div
      className={`relative min-h-screen overflow-hidden bg-[#F7F9FA] ${PUBLIC_SITE_SCALE_ROOT_CLASS}`}
    >
      <PublicMarketingHtmlScale />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-16 h-72 w-72 rounded-full bg-[#2980B9]/15 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 top-48 h-96 w-96 rounded-full bg-[#2980B9]/10 blur-3xl"
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
