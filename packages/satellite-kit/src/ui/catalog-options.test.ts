import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterCatalogOptions } from "./catalog-options.js";

function option(index: number, extra?: { value?: string; label?: string; keywords?: string }) {
  return {
    value: `id-${index}`,
    label: `Future guest ${index} · ${1000 + index} · CONFIRMED`,
    ...extra,
  };
}

describe("filterCatalogOptions", () => {
  const inHouse = {
    value: "stay-903",
    label: "Anton Taku · 903 · IN_HOUSE",
    keywords: "Anton Taku 903 IN_HOUSE Ekaterina Bukatar",
  };
  const future = Array.from({ length: 120 }, (_, index) => option(index));
  const options = [...future, inHouse];

  it("keeps a closed list to the cap", () => {
    const visible = filterCatalogOptions(options, "", 50);
    assert.equal(visible.length, 50);
    assert.equal(
      visible.some((row) => row.value === "stay-903"),
      false,
    );
  });

  it("finds a row past the closed-list cap by room, name, and party keywords", () => {
    for (const query of ["903", "Anton", "Ekaterina Bukatar"]) {
      const found = filterCatalogOptions(options, query, 50);
      assert.equal(found.length, 1, query);
      assert.equal(found[0]?.value, "stay-903");
    }
  });

  it("does not let the cap hide the only room match", () => {
    const found = filterCatalogOptions(options, "903", 50);
    assert.ok(found.some((row) => row.keywords?.includes("Ekaterina")));
  });
});
