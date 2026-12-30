import { filterDishesForQuery } from "@/lib/new-mode/dish-search";

describe("fnb-web-pr2", () => {
  it("filterDishesForQuery matches name and PLU case-insensitively", () => {
    const rows = [
      { id: "1", plu: "PLU-01", name: "Dolma", priceAzn: 5, categoryName: "Hot" },
      { id: "2", plu: "X99", name: "Çörək", priceAzn: 1, categoryName: "Bread" },
    ];
    expect(filterDishesForQuery(rows, "dol").map((r) => r.id)).toEqual(["1"]);
    expect(filterDishesForQuery(rows, "x99").map((r) => r.id)).toEqual(["2"]);
    expect(filterDishesForQuery(rows, "  ")).toEqual([]);
  });
});