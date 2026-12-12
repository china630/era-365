type CatalogSearchOption = {
  value: string;
  label: string;
  keywords?: string;
};

/**
 * Visible window for a catalog combobox.
 * An empty query keeps the first `maxResults` rows (callers that care about
 * priority must sort before passing options). A typed query searches the full
 * list (label, value, and keywords) and only then applies the cap, so a match
 * past the closed-list window is not dropped.
 */
export function filterCatalogOptions<T extends CatalogSearchOption>(
  options: T[],
  query: string,
  maxResults = 50,
  serverSearch = false,
): T[] {
  const cap = Number.isFinite(maxResults) && maxResults > 0 ? Math.floor(maxResults) : 50;
  if (serverSearch) return options.slice(0, cap);
  const q = query.trim().toLowerCase();
  const matched = !q
    ? options
    : options.filter(
        (option) =>
          option.label.toLowerCase().includes(q) ||
          option.value.toLowerCase().includes(q) ||
          (option.keywords ?? "").toLowerCase().includes(q),
      );
  return matched.slice(0, cap);
}
