import {
  planDiagnosticCompletionLines,
  planLabCollectionLines,
  type ResolvedBomLine,
} from "../service-consumable-basis";

function bom(lines: ResolvedBomLine[]): Map<string, ResolvedBomLine[]> {
  const map = new Map<string, ResolvedBomLine[]>();
  for (const line of lines) {
    const list = map.get(line.serviceId) ?? [];
    list.push(line);
    map.set(line.serviceId, list);
  }
  return map;
}

describe("lab collection consumable basis", () => {
  const lines = bom([
    { serviceId: "cbc", sku: "GLOVE", qty: 1, basis: "PER_COLLECTION" },
    { serviceId: "esr", sku: "GLOVE", qty: 1, basis: "PER_COLLECTION" },
    { serviceId: "cbc", sku: "EDTA", qty: 1, basis: "PER_SERVICE" },
    { serviceId: "esr", sku: "REAGENT", qty: 2, basis: "PER_SERVICE" },
  ]);

  it("dedupes PER_COLLECTION by SKU and container and keeps PER_SERVICE per test", () => {
    const planned = planLabCollectionLines({
      specimenId: "spec-1",
      containerType: "EDTA",
      items: [
        { itemId: "item-cbc", serviceId: "cbc" },
        { itemId: "item-esr", serviceId: "esr" },
      ],
      linesByServiceId: lines,
    });
    expect(planned.map((row) => row.idempotencyKey)).toEqual([
      "clinic-lab:spec-1:EDTA:GLOVE",
      "clinic-lab:spec-1:item-cbc:EDTA",
      "clinic-lab:spec-1:item-esr:REAGENT",
    ]);
  });

  it("writes off again when the specimen id changes", () => {
    const again = planLabCollectionLines({
      specimenId: "spec-2",
      containerType: "EDTA",
      items: [{ itemId: "item-cbc", serviceId: "cbc" }],
      linesByServiceId: lines,
    });
    expect(again[0]?.idempotencyKey).toBe("clinic-lab:spec-2:EDTA:GLOVE");
  });
});

describe("diagnostic completion consumables", () => {
  it("writes one PER_SERVICE row per study and one shared PER_COLLECTION SKU", () => {
    const planned = planDiagnosticCompletionLines({
      labOrderId: "order-1",
      items: [
        { itemId: "us", serviceId: "svc-us" },
        { itemId: "ecg", serviceId: "svc-ecg" },
      ],
      linesByServiceId: bom([
        { serviceId: "svc-us", sku: "GEL", qty: 1, basis: "PER_COLLECTION" },
        { serviceId: "svc-ecg", sku: "GEL", qty: 1, basis: "PER_COLLECTION" },
        { serviceId: "svc-ecg", sku: "ELECTRODE", qty: 4, basis: "PER_SERVICE" },
      ]),
    });
    expect(planned.map((row) => [row.idempotencyKey, row.qty])).toEqual([
      ["clinic-dx:order-1:shared:GEL", 1],
      ["clinic-dx:order-1:ecg:ELECTRODE", 4],
    ]);
  });
});
