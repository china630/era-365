export type DishSearchRow = {
  id: string;
  plu: string;
  name: string;
  priceAzn: string | number;
  categoryName: string;
  soldOut?: boolean;
};

/** Case- and diacritic-insensitive match (8.1.4: «cay» matches «Çay»). */
export function normalizeDishSearchText(input: string): string {
  let folded = input
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  const azMap: Array<[RegExp, string]> = [
    [/ə/gi, "e"],
    [/ö/gi, "o"],
    [/ü/gi, "u"],
    [/ş/gi, "s"],
    [/ğ/gi, "g"],
    [/ı/gi, "i"],
    [/ç/gi, "c"],
  ];
  for (const [re, rep] of azMap) folded = folded.replace(re, rep);
  return folded.toLocaleLowerCase("az-AZ");
}

function norm(input: string): string {
  return normalizeDishSearchText(input);
}

export function filterDishesForQuery(
  rows: DishSearchRow[],
  query: string,
  limit = 10,
): DishSearchRow[] {
  const needle = norm(query);
  if (!needle) return [];
  return rows
    .filter(
      (row) =>
        norm(row.name).includes(needle) ||
        norm(row.plu).includes(needle),
    )
    .slice(0, limit);
}

/** Order grid: show all dishes when search is empty; otherwise filter by header search. */
export function dishesForOrderGrid<T extends { id: string }>(
  dishes: T[],
  dishRows: DishSearchRow[],
  menuQuery: string,
): T[] {
  const needle = menuQuery.trim();
  if (!needle) return dishes;
  const ids = new Set(filterDishesForQuery(dishRows, menuQuery).map((row) => row.id));
  return dishes.filter((item) => ids.has(item.id));
}