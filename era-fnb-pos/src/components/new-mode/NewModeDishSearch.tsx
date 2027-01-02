"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MODAL_INPUT_CLASS } from "@/lib/design-system";
import { filterDishesForQuery, type DishSearchRow } from "@/lib/new-mode/dish-search";

type Props = {
  dishes: DishSearchRow[];
  compact?: boolean;
  centered?: boolean;
  onPick: (dish: DishSearchRow) => void;
  onFilterOrder?: (query: string) => void;
  orderMode?: boolean;
};

export default function NewModeDishSearch({
  dishes,
  compact,
  centered,
  onPick,
  onFilterOrder,
  orderMode,
}: Props) {
  const t = useTranslations("newMode.search");
  const tc = useTranslations("common");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query), 200);
    return () => window.clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (orderMode && onFilterOrder) onFilterOrder(debounced);
  }, [debounced, onFilterOrder, orderMode]);

  const suggestions = useMemo(
    () => (orderMode ? [] : filterDishesForQuery(dishes, debounced, 10)),
    [dishes, debounced, orderMode],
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

  const widthClass = centered
    ? "relative w-full"
    : `relative min-w-[11rem] ${compact ? "max-w-[14rem] flex-1" : "max-w-md flex-1"}`;

  return (
    <div ref={rootRef} className={widthClass}>
      <input
        className={`${MODAL_INPUT_CLASS} ${centered ? "h-9 text-sm" : ""}`}
        type="search"
        value={query}
        placeholder={t("placeholder")}
        onChange={(e) => {
          setQuery(e.target.value);
          if (!orderMode) setOpen(true);
        }}
        onFocus={() => {
          if (!orderMode && debounced.trim()) setOpen(true);
        }}
      />
      {query ? (
        <button
          type="button"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7F8C8D]"
          aria-label={tc("cancel")}
          onClick={() => {
            setQuery("");
            setDebounced("");
            if (onFilterOrder) onFilterOrder("");
            setOpen(false);
          }}
        >
          ✕
        </button>
      ) : null}
      {!orderMode && open && debounced.trim() ? (
        <ul className="absolute left-0 right-0 top-full z-40 mt-1 max-h-72 list-none overflow-y-auto rounded-lg border border-[#D5DADF] bg-white p-1 shadow-lg">
          {suggestions.length === 0 ? (
            <li className="px-3 py-2 text-sm text-[#7F8C8D]">{t("empty")}</li>
          ) : (
            suggestions.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 rounded px-3 py-2 text-left text-sm hover:bg-[#F4F6F7]"
                  onClick={() => {
                    onPick(row);
                    setQuery("");
                    setDebounced("");
                    setOpen(false);
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {row.name}
                    <span className="ml-1 text-xs text-[#7F8C8D]">{row.categoryName}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[#1E8449]">
                    {Number(row.priceAzn).toFixed(2)}
                  </span>
                  {row.soldOut ? (
                    <span className="rounded bg-[#C0392B] px-1 text-[0.625rem] font-bold text-white">
                      {t("stop")}
                    </span>
                  ) : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}