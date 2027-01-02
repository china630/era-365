"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import NewModeSearchField from "@/components/new-mode/NewModeSearchField";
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

  function clearQuery() {
    setQuery("");
    setDebounced("");
    if (onFilterOrder) onFilterOrder("");
    setOpen(false);
  }

  function submitSearch() {
    const q = query.trim();
    if (!q) return;
    if (orderMode) {
      onFilterOrder?.(q);
      const rows = filterDishesForQuery(dishes, q, 20);
      if (rows.length === 0) return;
      const lower = q.toLowerCase();
      const exact =
        rows.find((row) => row.plu?.toLowerCase() === lower) ??
        rows.find((row) => row.name.toLowerCase() === lower);
      onPick(exact ?? rows[0]);
      clearQuery();
      return;
    }
    setOpen(true);
    if (suggestions.length === 1) {
      onPick(suggestions[0]);
      clearQuery();
    }
  }

  const widthClass = centered
    ? "relative w-full"
    : `relative min-w-[11rem] ${compact ? "max-w-[14rem] flex-1" : "max-w-md flex-1"}`;

  return (
    <div ref={rootRef} className={widthClass}>
      <NewModeSearchField
        value={query}
        placeholder={t("placeholder")}
        ariaLabel={t("placeholder")}
        searchButtonLabel={t("searchAction")}
        onChange={(value) => {
          setQuery(value);
          if (!orderMode) setOpen(true);
        }}
        onSubmit={submitSearch}
        clearButtonLabel={tc("cancel")}
        onClear={clearQuery}
      />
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
                    clearQuery();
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