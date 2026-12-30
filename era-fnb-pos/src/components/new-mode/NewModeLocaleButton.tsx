"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import type { Locale } from "@era/i18n-common";
import { ERA_I18N_COOKIE, isLocale } from "@era/i18n-common";

const ORDER: Locale[] = ["az", "ru", "en"];

type Props = {
  ariaLabel: string;
};

export default function NewModeLocaleButton({ ariaLabel }: Props) {
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const persist = useCallback((next: Locale) => {
    try {
      localStorage.setItem(ERA_I18N_COOKIE, next);
    } catch {
      /* ignore */
    }
    document.cookie = `${ERA_I18N_COOKIE}=${next};path=/;max-age=31536000;SameSite=Lax`;
  }, []);

  const switchLocale = useCallback(
    async (next: Locale) => {
      if (next === locale) {
        setOpen(false);
        return;
      }
      persist(next);
      setOpen(false);
      try {
        await fetch("/api/locale", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ locale: next }),
        });
      } catch {
        /* cookie persisted */
      }
      router.refresh();
    },
    [locale, persist, router],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const label = locale.toUpperCase();

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#D5DADF] bg-white text-xs font-bold"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </button>
      {open ? (
        <ul
          className="absolute right-0 top-full z-50 mt-1 min-w-[5rem] list-none rounded-lg border border-[#D5DADF] bg-white p-1 shadow-lg"
          role="listbox"
        >
          {ORDER.map((code) => (
            <li key={code}>
              <button
                type="button"
                role="option"
                aria-selected={code === locale}
                className={`flex w-full items-center justify-between rounded px-3 py-2 text-sm font-semibold ${
                  code === locale ? "bg-[#EAF3FB] text-[#2980B9]" : "text-[#2C3E50]"
                }`}
                onClick={() => void switchLocale(code)}
              >
                {code.toUpperCase()}
                {code === locale ? <span aria-hidden>✓</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function readStoredLocale(): Locale | null {
  if (typeof window === "undefined") return null;
  try {
    const fromLs = localStorage.getItem(ERA_I18N_COOKIE);
    if (fromLs && isLocale(fromLs)) return fromLs;
  } catch {
    /* ignore */
  }
  return null;
}