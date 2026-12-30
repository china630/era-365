export type DishSearchRow = {
  id: string;
  plu: string;
  name: string;
  priceAzn: string | number;
  categoryName: string;
  soldOut?: boolean;
};

function norm(input: string): string {
  return input.trim().toLocaleLowerCase("az-AZ");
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