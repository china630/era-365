"use client";

import type { ReactNode } from "react";

/**
 * Page title band inside the shell column.
 * The title row is a fixed 32px line: the h1 stays at the top (shell contract
 * y=80) and actions stay on that same line. Subtitle, breadcrumbs (`leading`),
 * and filter/tab strips sit under the row, still full width of the column.
 */
export function PageHeader({
  title,
  subtitle,
  leading,
  actions,
  className = "",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
  /** Extra classes on `<header>`. Keep the default bottom margin on list pages. */
  className?: string;
}) {
  const hasLeading = leading != null && leading !== "";
  const hasSubtitle = subtitle != null && subtitle !== "";
  return (
    <header
      className={["era-page-header mb-3", className].filter(Boolean).join(" ")}
    >
      <div className="flex h-8 flex-nowrap items-start justify-between gap-3">
        <div className="min-w-0 self-start">
          <h1 className="m-0 truncate text-left text-xl font-semibold leading-7 text-[#34495E]">
            {title}
          </h1>
        </div>
        {actions ? (
          <div className="flex h-8 min-w-0 shrink-0 flex-nowrap items-center justify-end gap-2">
            {actions}
          </div>
        ) : null}
      </div>
      {hasSubtitle ? (
        <div className="mt-0.5 truncate text-left text-xs leading-snug text-[#7F8C8D]">
          {subtitle}
        </div>
      ) : null}
      {hasLeading ? (
        <div className="mt-2 flex w-full min-w-0 flex-wrap items-center gap-2">{leading}</div>
      ) : null}
    </header>
  );
}
